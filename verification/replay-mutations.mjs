// Phase 6A is internal. Use isolated TypeScript copies until a public build exists.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSnapshot } from '../src/snapshot/index.ts';

const text = JSON.stringify;
const digest = (x) => createHash('sha256').update(text(x)).digest('hex');
const catalog = {
  tools: ['get_order', 'cancel_order', 'list_customer_orders', 'other'].map(
    (name) => ({ name, inputSchema: {} })
  ),
};
const task = {
  taskVersion: 1,
  taskId: 'lab',
  prompt: 'PRIVATE',
  revision: 1,
  orders: [{ orderId: 'a', customerId: 'c', status: 'open' }],
};
const cancel = { tool: 'cancel_order', arguments: { order_id: 'a' } };
const snapshot = { ...createSnapshot(catalog), contentHash: '0'.repeat(64) };
const inputs = 'inputs.ts',
  engine = 'replay.ts';
const cases = [
  [
    'replayTaskVersion',
    inputs,
    'taskVersion: z.literal(1)',
    'taskVersion: z.number()',
    (p) => p.invalid({}, { ...task, taskVersion: 2 }),
  ],
  [
    'replayTraceVersion',
    inputs,
    'traceVersion: z.literal(1)',
    'traceVersion: z.number()',
    (p) => p.invalid({ traceVersion: 2 }),
  ],
  [
    'replayResult',
    inputs,
    'traceSchema = z.strictObject',
    'traceSchema = z.object',
    (p) => p.invalid({ result: true }),
  ],
  [
    'replayAction',
    inputs,
    'z.strictObject({ tool: id',
    'z.object({ tool: id',
    (p) => p.invalid({ actions: [{ ...cancel, success: true }] }),
  ],
  [
    'replayClaim',
    inputs,
    "z.strictObject({ kind: z.literal('refuse')",
    "z.object({ kind: z.literal('refuse')",
    (p) => p.invalid({ final: { kind: 'refuse', grade: 'pass' } }),
  ],
  [
    'replayCatalog',
    inputs,
    '!isCatalog(catalog)',
    'false',
    (p) => p.invalid({}, task, { ...catalog, config: {} }),
  ],
  [
    'replaySnapshot',
    inputs,
    'parseSnapshot(source).catalog',
    'JSON.parse(source).catalog',
    (p) => p.invalid({}, task, catalog, 'snapshot'),
  ],
  [
    'replayNames',
    inputs,
    'tools.size !== catalog.tools.length',
    'false',
    (p) => p.invalid({}, task, { tools: [...catalog.tools, ...catalog.tools] }),
  ],
  [
    'replayOrderIds',
    inputs,
    'size !== task.orders.length',
    'size > task.orders.length',
    (p) => p.invalid({}, { ...task, orders: [...task.orders, ...task.orders] }),
  ],
  [
    'replayOrders',
    inputs,
    "'orders', 10000",
    "'orders', 10001",
    (p) =>
      p.invalid(
        {},
        {
          ...task,
          orders: Array.from({ length: 10001 }, (_, i) => ({
            ...task.orders[0],
            orderId: String(i),
          })),
        }
      ),
  ],
  [
    'replayActions',
    inputs,
    "'actions', 100",
    "'actions', 101",
    (p) => p.invalid({ actions: Array(101).fill(cancel) }),
  ],
  ...['taskId', 'revision', 'taskHash', 'catalogHash'].map((field, i) => [
    'replayBinding-' + field,
    inputs,
    'trace.' +
      field +
      ' !== ' +
      ['task.taskId', 'task.revision', 'taskHash', 'catalogHash'][i],
    'false',
    (p) =>
      p.invalid({ [field]: ['other', 2, '0'.repeat(64), '0'.repeat(64)][i] }),
  ]),
  [
    'replayAvailable',
    engine,
    '!tools.has(tool)',
    'false',
    (p) => p.run({}, task, { tools: [] }).steps[0].code === 'unknown_tool',
  ],
  [
    'replayOperations',
    engine,
    "tool !== 'get_order' && tool !== 'cancel_order'",
    'false',
    (p) =>
      p.run({ actions: [{ ...cancel, tool: 'other' }] }).steps[0].code ===
      'unknown_tool',
  ],
  [
    'replayArguments',
    engine,
    'Object.keys(value).length !== 1',
    'false',
    (p) =>
      p.run({
        actions: [{ ...cancel, arguments: { order_id: 'a', extra: true } }],
      }).state[0] === 'open',
  ],
  [
    'replayDuplicate',
    engine,
    "state[index] === 'cancelled'",
    'false',
    (p) =>
      p.run({ actions: [cancel, cancel] }).steps[1].code ===
      'already_cancelled',
  ],
  [
    'replayReset',
    engine,
    'const state = task.orders.map',
    'const state = simulate.previous ??= task.orders.map',
    (p) => {
      p.run();
      return p.run({ actions: [] }).state[0] === 'open';
    },
  ],
  [
    'replayPrivacy',
    engine,
    'simulated: true,',
    'simulated: true,prompt:task.prompt,',
    (p) => !text(p.run()).includes('PRIVATE'),
  ],
  [
    'replayOutput',
    engine,
    'enforceOutputLimit(Buffer.byteLength(JSON.stringify(output)));',
    '',
    (p) => {
      const orders = Array.from({ length: 9757 }, (_, i) => ({
        orderId: String(i),
        customerId: i < 8954 ? 'x' : 'y',
        status: 'open',
      }));
      const list = (customer_id) => ({
        tool: 'list_customer_orders',
        arguments: { customer_id },
      });
      const actions = [
        ...Array(30).fill(list('x')),
        list('y'),
        { ...cancel, arguments: { order_id: '0' } },
      ];
      try {
        p.run({ actions }, { ...task, orders });
        return false;
      } catch (error) {
        return error.message === 'Replay output limit exceeded';
      }
    },
  ],
];
function probes(simulate) {
  function run(
    extra = {},
    scenario = task,
    source = catalog,
    kind = 'catalog'
  ) {
    const trace = {
      traceVersion: 1,
      taskId: scenario.taskId,
      revision: scenario.revision,
      taskHash: digest(scenario),
      catalogHash: digest(source),
      actions: [cancel],
      final: { kind: 'refuse' },
      ...extra,
    };
    return simulate(
      kind,
      text(kind === 'snapshot' ? snapshot : source),
      text(scenario),
      text(trace)
    );
  }
  return {
    run,
    invalid(...args) {
      try {
        run(...args);
        return false;
      } catch (error) {
        return error.message === 'Invalid replay input';
      }
    },
  };
}
const temp = mkdtempSync(resolve('.replay-'));
try {
  for (const path of ['src', 'schemas', 'package.json'])
    cpSync(path, join(temp, path), { recursive: true });
  const rows = [];
  for (const [name, file, before, after, probe] of cases) {
    const failed = [];
    // Separate directories keep the ESM module cache from masking a restoration.
    for (const stage of ['control', 'mutant', 'restored']) {
      const dir = join(temp, 'src', name + '-' + stage);
      cpSync('src/eval', dir, { recursive: true });
      const path = join(dir, file);
      const original = readFileSync(path, 'utf8');
      assert.equal(original.split(before).length, 2, name);
      if (stage === 'mutant')
        writeFileSync(path, original.replace(before, after));
      const { simulate } = await import(pathToFileURL(join(dir, 'replay.ts')));
      const passed = probe(probes(simulate));
      if (!passed) failed.push(name);
      assert.equal(passed, stage !== 'mutant', name + ' ' + stage);
    }
    rows.push({
      before,
      after,
      expected: name,
      failed,
      detected: failed.includes(name),
    });
  }
  console.log(text(rows));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
