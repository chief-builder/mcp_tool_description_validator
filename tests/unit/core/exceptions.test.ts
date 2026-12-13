import { expect, it, vi, afterEach } from 'vitest';
import {
  validate,
  createApp,
  formatSarifOutput,
  formatHumanOutput,
  type ToolDefinition,
} from '../../../src/index.js';
import { RULES } from '../../../src/rules/index.js';
const lock = { policyVersion: 1, lock: true } as const;
const echo: ToolDefinition = {
  name: 'echo',
  inputSchema: { type: 'object' },
  source: { type: 'file', location: 'x', raw: {} },
};
const bad = {
  ...echo,
  inputSchema: {
    type: 'object',
    properties: { url: { type: 'string' }, uri: { type: 'string' } },
  },
};
const expiry = '2031-01-01T00:00:00Z';
const clock = Date.parse(expiry);
const entry = {
  id: 'review-42',
  tool: 'echo',
  rule: 'SEC-005',
  reason: 'PRIVATE-REASON',
  expiresAt: expiry,
  catalogDigest: '0'.repeat(64),
};
const run = (tools: ToolDefinition[], exceptions: (typeof entry)[] = []) =>
  validate(tools, { operatorPolicy: { ...lock, exceptions } });
const bind = async (tools: ToolDefinition[]) => ({
  ...entry,
  catalogDigest: (await run(tools)).policyDecision!.catalogDigest,
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
it('reproduces independent vectors and omits the decision when unlocked', async () => {
  expect((await run([])).policyDecision).toMatchObject({
    allowed: true,
    catalogDigest:
      '3479ade5ff04fc7da136cd3a7ba5ca8b37e1ef4ce9d7f2250d974e59b605ff6b',
  });
  expect((await bind([echo])).catalogDigest).toBe(
    '9b8bd9457ec031d7948f39817280109d7d8997c64f3be7ee0d5df102d63cc147'
  );
  expect(await validate([], { discoverConfig: false })).not.toHaveProperty(
    'policyDecision'
  );
});
it('preserves findings and scores through the expiry boundary', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const tools = [bad];
  const record = await bind(tools);
  const base = await run(tools);
  for (const offset of [-1, 0, 1]) {
    vi.setSystemTime(clock + offset);
    const result = await run(tools, [record]);
    expect(result.issues).toEqual(base.issues);
    expect(result.summary).toEqual(base.summary);
    expect(result.tools).toEqual(base.tools);
    expect(result.valid).toBe(false);
    expect(result.policyDecision!.applied).toHaveLength(offset < 0 ? 2 : 0);
    expect(result.policyDecision!.blockingErrors).toBe(
      base.summary.issuesBySeverity.error - (offset < 0 ? 2 : 0)
    );
    expect(JSON.stringify(result)).not.toContain(entry.reason);
  }
});
it('rejects mismatched identities, duplicate names and changes to schema order', async () => {
  const record = await bind([bad]);
  for (const replacement of [
    { tool: 'Echo' },
    { rule: 'SEC-006' },
    { catalogDigest: entry.catalogDigest },
  ]) {
    expect(
      (await run([bad], [{ ...record, ...replacement }])).policyDecision!
        .applied
    ).toEqual([]);
  }
  expect(
    (await run([bad, bad], [await bind([bad, bad])])).policyDecision!.applied
  ).toEqual([]);
  expect((await bind([bad, echo])).catalogDigest).not.toBe(
    (await bind([echo, bad])).catalogDigest
  );
  expect(
    (
      await bind([
        {
          ...bad,
          inputSchema: {
            properties: bad.inputSchema.properties,
            type: 'object',
          },
        },
      ])
    ).catalogDigest
  ).not.toBe(record.catalogDigest);
  expect(
    (
      await bind([
        { ...echo, source: { ...echo.source, raw: { outputSchema: {} } } },
      ])
    ).catalogDigest
  ).not.toBe((await bind([echo])).catalogDigest);
  await expect(
    run([{ ...echo, inputSchema: { number: NaN } }])
  ).rejects.toThrow(/catalog/i);
});
it('rejects invalid targets, dates and duplicate records before serving', () => {
  for (const change of [
    { reason: ' ' },
    { expiresAt: '2031-02-29T00:00:00Z' },
    { expiresAt: '2031-01-01T00:00:00+00:00' },
    { rule: 'SCH-002' },
    { rule: 'UNKNOWN' },
    { catalogDigest: 'bad' },
    { tool: '*' },
  ]) {
    expect(() =>
      createApp({
        operatorPolicy: { ...lock, exceptions: [{ ...entry, ...change }] },
      })
    ).toThrow(/operator policy/i);
  }
  for (const change of [{ id: 'second' }, { tool: 'different' }])
    expect(() =>
      createApp({
        operatorPolicy: {
          ...lock,
          exceptions: [entry, { ...entry, ...change }],
        },
      })
    ).toThrow(/operator policy/i);
});
it('handles mixed authority per finding and preserves report severity', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock - 1);
  const tools = [
    {
      ...echo,
      icons: [{ src: 'http://example.invalid' }, {}],
    } as ToolDefinition,
  ];
  const record = { ...(await bind(tools)), rule: 'BP-010' };
  const result = await run(tools, [record]);
  expect(result.policyDecision!.applied).toHaveLength(1);
  expect(result.policyDecision!.allowed).toBe(false);
  expect(result.specificationStatus).toBe('fail');
  const sarif = JSON.parse(formatSarifOutput(result));
  expect(
    sarif.runs[0].results.filter(
      (r: { properties: { exception?: unknown } }) => r.properties.exception
    )
  ).toHaveLength(1);
  expect(formatHumanOutput(result, { quiet: true })).toContain(
    'Locked policy: BLOCK'
  );
});
it('never excepts execution failures or incomplete checks', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock - 1);
  const record = await bind([echo]);
  const spy = vi.spyOn(RULES['SEC-005'], 'check');
  spy.mockImplementation(() => {
    throw new Error('synthetic');
  });
  expect((await run([echo], [record])).policyDecision!.applied).toEqual([]);
  spy.mockReturnValue([
    {
      id: record.rule,
      tool: 'echo',
      category: 'security',
      severity: 'error',
      message: 'synthetic',
      incomplete: true,
    },
  ]);
  expect((await run([echo], [record])).policyDecision!.applied).toEqual([]);
});
it('rejects accessor-backed identity without invoking getters', async () => {
  const getter = vi.fn(() => echo);
  const catalog = [echo];
  Object.defineProperty(catalog, 0, { get: getter });
  const source = vi.fn(() => echo.source);
  const raw = vi.fn(() => ({ outputSchema: {} }));
  for (const tools of [
    catalog,
    [Object.defineProperty({ ...echo }, 'source', { get: source })],
    [
      {
        ...echo,
        source: Object.defineProperty({ ...echo.source }, 'raw', { get: raw }),
      },
    ],
    [
      {
        ...echo,
        source: { ...echo.source, raw: Object.create({ outputSchema: {} }) },
      },
    ],
  ]) {
    await expect(run(tools)).rejects.toThrow(/catalog/);
  }
  for (const read of [getter, source, raw]) expect(read).not.toHaveBeenCalled();
});
