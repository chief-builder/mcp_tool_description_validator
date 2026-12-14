import { it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
  snapshotFromFile,
} from '../../src/index.js';
const echo = {
  name: 'echo',
  inputSchema: { type: 'object' },
  'x-lab': { revision: 1 },
};
const source = { tools: [echo] };
const file = { provenance: { kind: 'file' } } as const;
it('matches both independent hashes and retains extensions and order', () => {
  const snap = createSnapshot(source, file);
  expect(snap.contentHash).toBe(
    '9e9d84e39bcbdc38ba2d50101bea3e2a7b4f8c190465bf8e5b851c330ce6661b'
  );
  expect(
    createSnapshot({ tools: [{ ...echo, 'x-lab': { revision: 2 } }] }, file)
      .contentHash
  ).toBe('27e6d44a411cc0c24dd056d80fb4ed6c6007dc4d68c4752cd9d920c7b9b1d673');
  expect(parseSnapshot(JSON.stringify(snap, null, 2))).toEqual(snap);
  for (const catalog of [
    { tools: [] },
    { tools: [echo, echo], version: 'v', 'x-team': true },
  ]) {
    const result = createSnapshot(catalog);
    expect(parseSnapshot(serializeSnapshot(result)).catalog).toEqual(catalog);
  }
});
it('rejects unsupported envelopes, tampering and source metadata', () => {
  const s = createSnapshot(source);
  for (const patch of [
    { snapshotVersion: 2 },
    { specVersion: 'bad' },
    { provenance: { kind: 'discovery' } },
    { provenance: { kind: 'file', endpoint: 'private' } },
    { operatorPolicy: {} },
    { contentHash: '0'.repeat(64) },
    { catalog: { tools: [] } },
  ]) {
    expect(() => parseSnapshot(JSON.stringify({ ...s, ...patch }))).toThrow(
      /Invalid snapshot|Snapshot .*limit/i
    );
  }
  expect(() => serializeSnapshot({ ...s, catalog: { tools: [] } })).toThrow(
    /Invalid snapshot|Snapshot .*limit/i
  );
  expect(() =>
    createSnapshot({ tools: [{ ...echo, source: { location: '/private' } }] })
  ).toThrow(/Invalid snapshot|Snapshot .*limit/i);
});
it('rejects ambiguous values without calling getters', () => {
  const get = vi.fn(() => 1);
  const cycle: any = {};
  cycle.self = cycle;
  for (const x of [
    Object.defineProperty({}, 'secret', { get, enumerable: true }),
    cycle,
    NaN,
    Infinity,
    9007199254740992,
    undefined,
    new Date(),
    BigInt(2),
    new Array(3),
  ]) {
    expect(() => createSnapshot({ ...source, x })).toThrow(
      /Invalid snapshot|Snapshot .*limit/i
    );
  }
  expect(get).not.toHaveBeenCalled();
});
it('checks UTF-8 bytes, counts and depth', () => {
  expect(() => createSnapshot({ tools: Array(10001).fill(echo) })).toThrow(
    /Invalid snapshot|Snapshot .*limit/i
  );
  expect(() => createSnapshot({ ...source, x: 'é'.repeat(4194304) })).toThrow(
    /Invalid snapshot|Snapshot .*limit/i
  );
  expect(() => createSnapshot({ ...source, x: Array(500000).fill(0) })).toThrow(
    /Invalid snapshot|Snapshot .*limit/i
  );
  let nested: unknown = {};
  for (let n = 0; n < 64; n++) nested = [nested];
  expect(() => createSnapshot({ ...source, nested })).toThrow(
    /Invalid snapshot|Snapshot .*limit/i
  );
});
it('reads raw JSON and YAML and rejects lossy or invalid files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'snapshot-'));
  try {
    for (const ext of ['json', 'yaml', 'yml']) {
      const path = join(dir, 'tool.' + ext);
      writeFileSync(
        path,
        ext === 'json'
          ? JSON.stringify(echo)
          : 'name: echo\ninputSchema: {type: object}\nx-lab: {revision: 1}\n'
      );
      expect(await snapshotFromFile(path)).toEqual(
        createSnapshot(source, file)
      );
    }
    for (const [ext, body] of [
      ['json', '{"tools":[],"tool\\u0073":[]}'],
      ['json', '{"tools":[],"n":1e999}'],
      ['json', '{"tools":[{"name":"x","inputSchema":[]}]}'],
      ['yaml', 'tools: []\ntools: []'],
      ['yaml', 'tools: []\n3: hi'],
      ['txt', '{}'],
    ]) {
      const path = join(dir, 'invalid.' + ext);
      writeFileSync(path, body);
      await expect(snapshotFromFile(path)).rejects.toThrow(
        /Invalid snapshot|Snapshot .*limit/i
      );
    }
    const path = join(dir, 'bad.json');
    writeFileSync(path, Buffer.from([255]));
    await expect(snapshotFromFile(path)).rejects.toThrow(
      /Invalid snapshot|Snapshot .*limit/i
    );
    expect(readFileSync(path).length).toBe(1);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
it('accepts the exact byte, tool, value and nesting ceilings', () => {
  const small = serializeSnapshot(createSnapshot({ tools: [] }));
  expect(parseSnapshot(small.padEnd(8388608)).catalog.tools).toEqual([]);
  expect(
    createSnapshot({ tools: Array(10000).fill(echo) }).catalog.tools
  ).toHaveLength(10000);
  // Root, version, spec, provenance, kind, catalog, tools, extra and hash.
  expect(
    createSnapshot({ tools: [], extra: Array(500000 - 9).fill(0) }).catalog
      .extra
  ).toHaveLength(500000 - 9);
  let nested: unknown = {};
  for (let n = 0; n < 61; n++) nested = [nested];
  expect(createSnapshot({ tools: [], nested })).toBeDefined();
});
it('keeps literal extension keys and rejects altered order, nested duplicate names and invalid schema shapes', () => {
  const item = {
    name: 'a',
    inputSchema: { type: 'object', properties: {} },
    extra: JSON.parse('{"__proto__":"literal"}'),
  };
  const text = serializeSnapshot(createSnapshot({ tools: [item] }));
  expect(JSON.stringify(parseSnapshot(text).catalog.tools[0])).toBe(
    JSON.stringify(item)
  );
  for (const edit of [
    text.replace(
      '"type":"object","properties":{}',
      '"properties":{},"type":"object"'
    ),
    text.replace('"properties":{}', '"properties":{},"properties":{}'),
    text.replace('"name":"a"', '"name":"b"'),
  ]) {
    expect(() => parseSnapshot(edit)).toThrow(/Invalid snapshot/);
  }
});
