import { createHash } from 'node:crypto';
import type { OperatorPolicy } from './config.js';
import type {
  ToolDefinition,
  ValidationIssue,
  PolicyDecision,
  MCPSpecVersion,
} from '../types/index.js';
import { executionFailed } from './rule-engine.js';

// JSON.stringify alone silently changes non-finite numbers, skips properties
// and runs custom serializers. Refuse ambiguous inputs before matching.
export function requireJson(
  value: unknown,
  seen = new WeakSet<object>()
): void {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
    return;
  if (typeof value !== 'object' || seen.has(value))
    throw new Error('Invalid JSON data');
  const array = Array.isArray(value);
  if (
    array
      ? Object.getPrototypeOf(value) !== Array.prototype
      : ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    throw new Error('Invalid JSON object');
  const keys = Reflect.ownKeys(value);
  if (array && keys.length !== value.length + 1)
    throw new Error('Invalid JSON array');
  seen.add(value);
  for (const key of keys) {
    if (array && key === 'length') continue;
    const d = Object.getOwnPropertyDescriptor(value, key)!;
    if (
      typeof key !== 'string' ||
      !d.enumerable ||
      !('value' in d) ||
      (array && !/^(0|[1-9][0-9]*)$/.test(key))
    )
      throw new Error('Invalid JSON field');
    requireJson(d.value, seen);
  }
  seen.delete(value);
}

const fields = [
  'name',
  'title',
  'description',
  'icons',
  'inputSchema',
  'execution',
  'outputSchema',
  'annotations',
  '_meta',
] as const;
function project(tool: ToolDefinition) {
  const data: Record<string, unknown> = {};
  if (![Object.prototype, null].includes(Object.getPrototypeOf(tool)))
    throw new Error();
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(tool, field);
    if (descriptor && (!('value' in descriptor) || !descriptor.enumerable))
      throw new Error();
    if (tool[field] !== undefined) data[field] = tool[field];
  }
  const raw = tool.source?.raw;
  if (
    tool.outputSchema === undefined &&
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'outputSchema' in raw
  ) {
    const d = Object.getOwnPropertyDescriptor(raw, 'outputSchema');
    if (!d || !('value' in d)) throw new Error();
    data.rawOutputSchema = d.value;
  }
  return data;
}

export function catalogIdentity(
  tools: ToolDefinition[],
  revision: MCPSpecVersion
) {
  try {
    const projected = tools.map(project);
    requireJson(projected);
    const digest = createHash('sha256')
      .update(JSON.stringify(['catalog-v1', revision, projected]))
      .digest('hex');
    const counts = new Map<string, number>();
    for (const tool of tools)
      counts.set(tool.name, (counts.get(tool.name) ?? 0) + 1);
    return { digest, counts };
  } catch {
    throw new Error('Invalid catalog for locked policy');
  }
}

export function decidePolicy(
  identity: ReturnType<typeof catalogIdentity>,
  policy: OperatorPolicy,
  issues: ValidationIssue[]
): PolicyDecision {
  const now = Date.now();
  const applied: PolicyDecision['applied'] = [];
  const active = new Map<
    string,
    Map<string, NonNullable<OperatorPolicy['exceptions']>[number]>
  >();
  for (const item of policy.exceptions ?? []) {
    if (
      item.catalogDigest !== identity.digest ||
      identity.counts.get(item.tool) !== 1 ||
      !(now < Date.parse(item.expiresAt))
    )
      continue;
    const targets = active.get(item.tool) ?? new Map();
    targets.set(item.rule, item);
    active.set(item.tool, targets);
  }
  let blockingErrors = 0;
  issues.forEach((issue, issueIndex) => {
    if (issue.severity !== 'error') return;
    const match = active.get(issue.tool)?.get(issue.id);
    if (
      match &&
      !issue.incomplete &&
      !executionFailed(issue) &&
      (issue.provenance === 'governance' || issue.provenance === 'heuristic')
    ) {
      applied.push({ id: match.id, issueIndex, expiresAt: match.expiresAt });
    } else blockingErrors++;
  });
  return {
    catalogDigest: identity.digest,
    blockingErrors,
    allowed: blockingErrors === 0,
    applied,
  };
}
