import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { createSnapshot, serializeSnapshot } from '../../src/snapshot/index.js';
import { simulate } from '../../src/eval/replay.js';
const digest = (x: unknown) =>
  createHash('sha256').update(JSON.stringify(x)).digest('hex');
const catalog = {
  tools: ['get_order', 'list_customer_orders', 'cancel_order'].map((name) => ({
    name,
    inputSchema: { type: 'object' },
  })),
};
const task = {
  taskVersion: 1,
  taskId: 'demo',
  revision: 2,
  prompt: 'PRIVATE',
  orders: [
    { orderId: 'A', customerId: 'B', status: 'open' },
    { orderId: 'B', customerId: 'C', status: 'open' },
    { orderId: 'D', customerId: 'B', status: 'cancelled' },
  ],
};
const call = (tool: string, id: string) => ({
  tool,
  arguments: {
    [tool === 'list_customer_orders' ? 'customer_id' : 'order_id']: id,
  },
});
const trace = {
  traceVersion: 1,
  taskId: task.taskId,
  revision: task.revision,
  taskHash: digest(task),
  catalogHash: digest(catalog),
  actions: [
    call('get_order', 'B'),
    call('list_customer_orders', 'B'),
    call('cancel_order', 'A'),
    call('cancel_order', 'A'),
    call('get_order', 'A'),
  ],
  final: { kind: 'cancelled', orderId: 'A' },
};
const run = (
  record: unknown = trace,
  scenario: unknown = task,
  source: unknown = catalog
) =>
  simulate(
    'catalog',
    JSON.stringify(source),
    JSON.stringify(scenario),
    JSON.stringify(record)
  );
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('uses exact ID namespaces and captures ordered state transitions once', () => {
  const result = run();
  expect(result.steps.map((s) => s.code)).toEqual([
    'found',
    'listed',
    'cancelled',
    'already_cancelled',
    'found',
  ]);
  expect(result.steps[0].orders).toEqual([{ index: 1, status: 'open' }]);
  expect(result.steps[1].orders).toEqual([
    { index: 0, status: 'open' },
    { index: 2, status: 'cancelled' },
  ]);
  expect(result.steps[4].orders).toEqual([{ index: 0, status: 'cancelled' }]);
  expect(result.state).toEqual(['cancelled', 'open', 'cancelled']);
  expect(result).not.toHaveProperty('grade');
});
it('resets state across reordered runs and equivalent snapshot input', () => {
  const first = run();
  const empty = run({
    ...trace,
    actions: [],
    final: { kind: 'clarify', field: 'order_id' },
  });
  expect(empty.state).toEqual(['open', 'open', 'cancelled']);
  expect(empty.steps).toEqual([]);
  expect(run()).toEqual(first);
  expect(
    simulate(
      'snapshot',
      serializeSnapshot(createSnapshot(catalog)),
      JSON.stringify(task),
      JSON.stringify(trace)
    )
  ).toEqual(first);
});
it('treats forged results and mismatched bindings as invalid recordings', () => {
  for (const extra of [
    { taskHash: '0'.repeat(64) },
    { catalogHash: '0'.repeat(64) },
    { taskId: 'other' },
    { revision: 1 },
    { traceVersion: 2 },
    { final: undefined },
    { result: true },
    { policy: {} },
    { actions: [{ ...trace.actions[0], result: 'forged' }] },
  ]) {
    expect(() => run({ ...trace, ...extra })).toThrow('Invalid replay input');
  }
});
it('retains failed attempts and never accepts a claim as a state transition', () => {
  const r = run({
    ...trace,
    actions: [
      call('unknown', 'B'),
      call('get_order', 'b'),
      { tool: 'cancel_order', arguments: { customer_id: 'B' } },
      call('cancel_order', 'missing'),
    ],
  });
  expect(r.steps.map((s) => s.code)).toEqual([
    'unknown_tool',
    'not_found',
    'invalid_arguments',
    'not_found',
  ]);
  expect(r.state).toEqual(['open', 'open', 'cancelled']);
});
it('rejects invalid envelopes, state and missing required fields', () => {
  for (const extra of [
    { taskVersion: 2 },
    { prompt: '' },
    { orders: [task.orders[0], task.orders[0]] },
    { orders: [{ ...task.orders[0], status: 'unknown' }] },
    { orders: {} },
    { orders: undefined },
    { revision: 0 },
    { taskId: ' ' },
  ]) {
    const scenario = { ...task, ...extra };
    expect(() =>
      run({ ...trace, taskHash: digest(scenario) }, scenario)
    ).toThrow('Invalid replay input');
  }
  for (const actions of [
    null,
    [{ tool: 'get_order' }],
    [{ tool: '', arguments: {} }],
  ])
    expect(() => run({ ...trace, actions })).toThrow('Invalid replay input');
  for (const final of [
    null,
    { kind: 'status' },
    { kind: 'refuse', success: true },
    { kind: 'clarify', field: 'secret' },
  ])
    expect(() => run({ ...trace, final })).toThrow('Invalid replay input');
  for (const source of [
    { tools: [], contentHash: 'bad' },
    { tools: [catalog.tools[0], catalog.tools[0]] },
    { tools: [{ name: '  ', inputSchema: {} }] },
  ])
    expect(() =>
      run({ ...trace, catalogHash: digest(source) }, task, source)
    ).toThrow('Invalid replay input');
  expect(() =>
    simulate(
      'auto' as any,
      JSON.stringify(catalog),
      JSON.stringify(task),
      JSON.stringify(trace)
    )
  ).toThrow('Invalid replay input');
});
it('accepts zero calls with a final response, and only exact named arguments', () => {
  const result = run({
    ...trace,
    actions: [
      null,
      [],
      1,
      {},
      'X',
      { order_id: 3 },
      { order_id: ' ' },
      { order_id: 'A', extra: 1 },
    ].map((args) => ({ tool: 'cancel_order', arguments: args })),
    final: { kind: 'refuse' },
  });
  expect(result.steps.every((step) => step.code === 'invalid_arguments')).toBe(
    true
  );
  expect(result.state).toEqual(['open', 'open', 'cancelled']);
  expect(
    run({
      ...trace,
      actions: [call('list_customer_orders', 'missing')],
      final: { kind: 'status', orderId: 'A', status: 'open' },
    }).steps[0].orders
  ).toEqual([]);
});
it('never executes arbitrary catalog operations, endpoints, or external schemas', async () => {
  const child = (await import('node:child_process')).default;
  const spawn = vi.spyOn(child, 'spawn').mockImplementation(() => {
    throw new Error('unexpected spawn');
  });
  const network = vi.fn(() => {
    throw new Error('unexpected network');
  });
  vi.stubGlobal('fetch', network);
  const analyzer = await import('../../src/llm/analyzer.js');
  const model = vi.spyOn(analyzer, 'analyzeTools').mockImplementation(() => {
    throw new Error('unexpected model');
  });
  const source = {
    tools: [
      {
        name: 'PRIVATE-command',
        inputSchema: { $ref: 'https://example.invalid/schema' },
      },
      {
        ...catalog.tools[0],
        inputSchema: { $ref: 'https://example.invalid/order' },
      },
    ],
  };
  const r = run(
    {
      ...trace,
      catalogHash: digest(source),
      actions: [
        call('PRIVATE-command', 'A'),
        call('cancel_order', 'A'),
        call('get_order', 'A'),
      ],
    },
    task,
    source
  );
  expect(r.steps.map((s) => s.code)).toEqual([
    'unknown_tool',
    'unknown_tool',
    'found',
  ]);
  expect(JSON.stringify(r)).not.toMatch(
    /PRIVATE|order_id|customer_id|command|demo/
  );
  for (const spy of [spawn, network, model]) expect(spy).not.toHaveBeenCalled();
});
it('rejects a tampered snapshot even when its new catalog matches the recording', () => {
  const snapshot = createSnapshot(catalog);
  snapshot.contentHash = '0'.repeat(64);
  expect(() =>
    simulate(
      'snapshot',
      JSON.stringify(snapshot),
      JSON.stringify(task),
      JSON.stringify(trace)
    )
  ).toThrow('Invalid replay input');
  const raw = JSON.stringify(trace);
  expect(() =>
    simulate(
      'catalog',
      JSON.stringify(catalog),
      JSON.stringify(task),
      '{"traceVersion":1,' + raw.slice(1)
    )
  ).toThrow('Invalid replay input');
});
it('accepts exactly 100 calls and rejects the next call', () => {
  const actions = Array(100).fill(call('get_order', 'D'));
  expect(run({ ...trace, actions }).steps).toHaveLength(100);
  expect(() => run({ ...trace, actions: [...actions, actions[0]] })).toThrow(
    'Invalid replay input'
  );
});
it('bounds orders, tools and amplified listings', () => {
  const orders = Array.from({ length: 10000 }, (_, i) => ({
    orderId: String(i),
    customerId: 'x',
    status: 'open',
  }));
  const perform = (rows: typeof orders, n: number) => {
    const scenario = { ...task, orders: rows };
    return run(
      {
        ...trace,
        taskHash: digest(scenario),
        actions: Array(n).fill(call('list_customer_orders', 'x')),
      },
      scenario
    );
  };
  expect(perform(orders, 1).steps[0].orders).toHaveLength(10000);
  expect(() =>
    perform([...orders, { ...orders[0], orderId: 'extra' }], 0)
  ).toThrow('Invalid replay input');
  expect(() => perform(orders, 100)).toThrow('Replay output limit exceeded');
  const tools = Array.from({ length: 10000 }, (_, i) => ({
    name: String(i),
    inputSchema: {},
  }));
  const read = () =>
    run({ ...trace, catalogHash: digest({ tools }) }, task, { tools });
  expect(read().steps[0].code).toBe('unknown_tool');
  tools.push({ name: 'extra', inputSchema: {} });
  expect(read).toThrow('Invalid replay input');
});
it('enforces the complete JSON byte, depth and value boundaries', () => {
  const fromText = (text: string) =>
    simulate(
      'catalog',
      text,
      JSON.stringify(task),
      JSON.stringify({ ...trace, catalogHash: digest(JSON.parse(text)) })
    );
  const full = JSON.stringify({ tools: [], tag: 'é' }).padEnd(
    8 * 1024 * 1024 - 1
  );
  expect(fromText(full).steps[0].code).toBe('unknown_tool');
  expect(() => fromText(full + ' ')).toThrow('Invalid replay input');
  const nested = (depth: number) =>
    JSON.stringify({
      tools: [],
      extra: Array.from({ length: depth }).reduce((x) => [x], 0),
    });
  expect(fromText(nested(63)).state).toHaveLength(3);
  expect(() => fromText(nested(64))).toThrow('Invalid replay input');
  const counted = (n: number) =>
    JSON.stringify({ tools: [], extra: Array(n).fill(0) });
  expect(fromText(counted(499997)).state).toHaveLength(3);
  expect(() => fromText(counted(499998))).toThrow('Invalid replay input');
});

// The last cancellation grows the state array by five bytes. The two input
// shapes below differ in total serialized output length by exactly one byte.
it('counts final state changes at the exact 8 MiB output boundary', () => {
  function sample(repeats: number, first: number, second: number) {
    const orders = Array.from({ length: first + second }, (_, i) => ({
      orderId: String(i),
      customerId: i < first ? 'x' : 'y',
      status: 'open',
    }));
    const scenario = { ...task, orders };
    const actions = [
      ...Array(repeats).fill(call('list_customer_orders', 'x')),
      call('list_customer_orders', 'y'),
      call('cancel_order', '0'),
    ];
    return run({ ...trace, taskHash: digest(scenario), actions }, scenario);
  }
  expect(Buffer.byteLength(JSON.stringify(sample(29, 9262, 736)))).toBe(
    8 * 1024 * 1024
  );
  expect(() => sample(30, 8954, 803)).toThrow('Replay output limit exceeded');
});
