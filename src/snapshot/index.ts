import { createHash, randomUUID } from 'node:crypto';
import { open, link, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import Ajv from 'ajv';
import schema from '../../schemas/snapshot-v1.json';
import {
  DEFAULT_MCP_SPEC_VERSION,
  MCP_SPEC_VERSIONS,
  type MCPSpecVersion,
} from '../core/spec-versions.js';
import { captureTools } from '../parsers/mcp-client.js';
import {
  checkBytes,
  copyJson,
  plainOptions,
  invalid,
  parseJson,
  parseYaml,
} from './data.js';

export type SnapshotProvenance =
  | { kind: 'file' | 'library' }
  | { kind: 'discovery'; discoverySpecVersion: MCPSpecVersion };
export interface SnapshotCatalog extends Record<string, unknown> {
  tools: Array<{
    name: string;
    inputSchema: Record<string, unknown>;
    [key: string]: unknown;
  }>;
}
export interface CatalogSnapshot {
  snapshotVersion: 1;
  specVersion: MCPSpecVersion;
  provenance: SnapshotProvenance;
  catalog: SnapshotCatalog;
  contentHash: string;
}
const shape = new Ajv({ ownProperties: true }).compile<CatalogSnapshot>(schema);
function checked(input: unknown, verify: boolean): CatalogSnapshot {
  const data = copyJson(input);
  if (!shape(data)) invalid();
  const { specVersion, provenance, catalog } = data;
  const payload = {
    snapshotVersion: 1 as const,
    specVersion,
    provenance:
      provenance.kind === 'discovery'
        ? {
            kind: provenance.kind,
            discoverySpecVersion: provenance.discoverySpecVersion,
          }
        : { kind: provenance.kind },
    catalog,
  };
  const contentHash = createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
  if (verify && data.contentHash !== contentHash)
    throw new Error('Invalid snapshot content hash');
  const result = { ...payload, contentHash };
  checkBytes(Buffer.byteLength(JSON.stringify(result)));
  return result;
}

/** Capture raw JSON data, before attaching any internal source wrappers. */
export function createSnapshot(
  catalog: SnapshotCatalog,
  options: {
    specVersion?: MCPSpecVersion;
    provenance?: SnapshotProvenance;
  } = {}
): CatalogSnapshot {
  const {
    specVersion = DEFAULT_MCP_SPEC_VERSION,
    provenance = { kind: 'library' },
  } = plainOptions(options);
  return checked(
    {
      snapshotVersion: 1,
      specVersion,
      provenance,
      catalog,
      contentHash: '0'.repeat(64),
    },
    false
  );
}
export function verifySnapshot(input: unknown): CatalogSnapshot {
  return checked(input, true);
}

export function parseSnapshot(text: string): CatalogSnapshot {
  return checked(parseJson(text), true);
}
export function serializeSnapshot(snapshot: CatalogSnapshot): string {
  return JSON.stringify(checked(snapshot, true));
}

export async function readBounded(path: string) {
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) invalid();
    checkBytes(stat.size);
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      total += chunk.length;
      checkBytes(total);
      chunks.push(chunk);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Buffer.concat(chunks)
    );
  } finally {
    await handle.close();
  }
}

export async function snapshotFromFile(
  path: string,
  specVersion: MCPSpecVersion = DEFAULT_MCP_SPEC_VERSION
): Promise<CatalogSnapshot> {
  try {
    const ext = extname(path).toLowerCase();
    if (!['.json', '.yaml', '.yml'].includes(ext)) invalid();
    const text = await readBounded(path);
    const raw = ext === '.json' ? parseJson(text) : parseYaml(text);
    if (!raw || typeof raw !== 'object') invalid();
    const catalog = Array.isArray(raw)
      ? { tools: raw }
      : 'tools' in raw
        ? raw
        : { tools: [raw] };
    return createSnapshot(catalog as SnapshotCatalog, {
      specVersion,
      provenance: { kind: 'file' },
    });
  } catch {
    throw new Error('Invalid snapshot source file');
  }
}

export async function snapshotFromServer(
  server: string,
  options: {
    specVersion?: MCPSpecVersion;
    discoverySpecVersion?: MCPSpecVersion;
    timeout?: number;
  } = {}
): Promise<CatalogSnapshot> {
  const {
    specVersion = DEFAULT_MCP_SPEC_VERSION,
    discoverySpecVersion = specVersion,
    timeout,
  } = plainOptions(options);
  if (
    !MCP_SPEC_VERSIONS.includes(specVersion) ||
    !MCP_SPEC_VERSIONS.includes(discoverySpecVersion) ||
    (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout <= 0))
  )
    invalid();
  try {
    let bytes = 0;
    const listing = await captureTools(
      { server, timeout, specVersion: discoverySpecVersion },
      (page) => {
        bytes += Buffer.byteLength(JSON.stringify(page));
        checkBytes(bytes);
      }
    );
    const tools = listing.map((t) => t.source.raw) as SnapshotCatalog['tools'];
    return createSnapshot(
      { tools },
      { specVersion, provenance: { kind: 'discovery', discoverySpecVersion } }
    );
  } catch {
    throw new Error('Invalid snapshot discovery result');
  }
}

// Stage in the destination directory. Linking publishes the complete file
// atomically and fails if the destination already exists.
export async function writeSnapshot(path: string, snapshot: CatalogSnapshot) {
  const text = serializeSnapshot(snapshot);
  const temporary = join(dirname(path), '.snapshot-' + randomUUID());
  const handle = await open(temporary, 'wx', 0o600);
  try {
    try {
      await writeFile(handle, text);
    } finally {
      await handle.close();
    }
    await link(temporary, path);
  } finally {
    await unlink(temporary);
  }
}
