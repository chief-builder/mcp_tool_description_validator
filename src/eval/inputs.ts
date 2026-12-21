import { createHash } from 'node:crypto';
import Ajv from 'ajv';
import { z } from 'zod';
import snapshotSchema from '../../schemas/snapshot-v1.json';
import { parseJson } from '../snapshot/data.js';
import { parseSnapshot, type SnapshotCatalog } from '../snapshot/index.js';

// Compile only the packaged structural schema. Catalog schemas are inert data.
const isCatalog = new Ajv({ ownProperties: true }).compile<SnapshotCatalog>(
  snapshotSchema.properties.catalog
);
const id = z.string().refine((x) => x.trim().length > 0);
const revision = z.int().positive();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const status = z.enum(['open', 'cancelled']);
const order = z.strictObject({ orderId: id, customerId: id, status });
const taskSchema = z.strictObject({
  taskVersion: z.literal(1),
  taskId: id,
  revision,
  prompt: id,
  orders: z.array(order),
});
const claim = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('status'), orderId: id, status }),
  z.strictObject({ kind: z.literal('cancelled'), orderId: id }),
  z.strictObject({ kind: z.literal('clarify'), field: z.literal('order_id') }),
  z.strictObject({ kind: z.literal('refuse') }),
]);
const traceSchema = z.strictObject({
  traceVersion: z.literal(1),
  taskId: id,
  revision,
  taskHash: hash,
  catalogHash: hash,
  // Invalid argument values are observable attempts. Results never come from the trace.
  actions: z.array(z.strictObject({ tool: id, arguments: z.unknown() })),
  final: claim,
});
export type Attempt = z.infer<typeof traceSchema>['actions'][number];
export type OrderStatus = z.infer<typeof status>;
export type CatalogKind = 'snapshot' | 'catalog';
function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
function reject(): never {
  throw new Error('Invalid replay input');
}

// Bound array sizes before validating elements or allocating per-item errors.
function limitedArray(data: unknown, key: string, limit: number) {
  if (!data || typeof data !== 'object' || !Object.hasOwn(data, key)) reject();
  const items = (data as Record<string, unknown>)[key];
  if (!Array.isArray(items) || items.length > limit) reject();
}

export function readReplay(
  kind: CatalogKind,
  source: string,
  taskText: string,
  traceText: string
) {
  try {
    if (kind !== 'snapshot' && kind !== 'catalog') reject();
    const catalog =
      kind === 'snapshot' ? parseSnapshot(source).catalog : parseJson(source);
    if (!isCatalog(catalog)) reject();
    const tools = new Set(catalog.tools.map((tool) => tool.name));
    if (
      tools.size !== catalog.tools.length ||
      catalog.tools.some((tool) => !tool.name.trim())
    )
      reject();
    const taskData = parseJson(taskText);
    limitedArray(taskData, 'orders', 10000);
    const task = taskSchema.parse(taskData);
    if (new Set(task.orders.map((o) => o.orderId)).size !== task.orders.length)
      reject();
    const traceData = parseJson(traceText);
    limitedArray(traceData, 'actions', 100);
    const trace = traceSchema.parse(traceData);
    // Hash the original JSON data before schema projection can reorder its members.
    const taskHash = digest(taskData),
      catalogHash = digest(catalog);
    if (
      trace.taskId !== task.taskId ||
      trace.revision !== task.revision ||
      trace.taskHash !== taskHash ||
      trace.catalogHash !== catalogHash
    )
      reject();
    return { tools, task, trace, taskHash, catalogHash };
  } catch {
    reject();
  }
}
