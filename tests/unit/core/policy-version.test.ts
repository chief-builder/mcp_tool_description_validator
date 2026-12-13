import { expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  getDefaultConfig,
  mergeConfig,
  resolveConfig,
  validateUserConfig,
  validateRequestConfig,
} from '../../../src/core/config.js';
import { validate, validateServer } from '../../../src/core/validator.js';
import { createApp, startServer } from '../../../src/service/server.js';
import { serve } from '@hono/node-server';
import { fetchToolsFromServer } from '../../../src/parsers/mcp-client.js';
import { analyzeTools } from '../../../src/llm/analyzer.js';
import { executeRules } from '../../../src/core/rule-engine.js';

vi.mock('@hono/node-server', () => ({ serve: vi.fn() }));
vi.mock('../../../src/parsers/mcp-client.js', () => ({
  fetchToolsFromServer: vi.fn(),
}));
vi.mock('../../../src/llm/analyzer.js', () => ({ analyzeTools: vi.fn() }));
vi.mock('../../../src/core/rule-engine.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../src/core/rule-engine.js')
  >()),
  executeRules: vi.fn(),
}));

const one = { policyVersion: 1 } as const;
const bad = { policyVersion: 2 } as unknown as typeof one;
it.each(
  [0, 2, -1, 1.5, '1', true, null, [], {}, NaN, Infinity].map((value) => ({
    value,
  }))
)('rejects $value without coercion', ({ value }) => {
  for (const parse of [
    validateRequestConfig,
    (raw: unknown) => validateUserConfig(raw, 'file'),
  ]) {
    expect(() => parse({ policyVersion: value })).toThrow(/policyVersion.*1/);
  }
});
it('preserves optional marker, aliases, nullable sections and strict keys', () => {
  expect(mergeConfig({ policyVersion: undefined })).not.toHaveProperty(
    'policyVersion'
  );
  expect(mergeConfig(one)).toEqual({ ...getDefaultConfig(), ...one });
  expect(
    validateUserConfig(
      { ...one, rules: { 'BP-005': 'off', 'BP-006': 'on' }, output: null },
      'file'
    )
  ).toEqual({
    ...one,
    rules: { 'BP-005': false, 'BP-006': true },
    output: undefined,
  });
  for (const extra of [
    { version: 1 },
    { rules: { bogus: true } },
    { profile: 'bogus' },
    { specVersion: '1' },
  ])
    expect(() => validateUserConfig({ ...one, ...extra }, 'file')).toThrow();
});
it('checks each file and inline layer before overlays', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'policy-'));
  try {
    const path = join(dir, 'c.json');
    for (const [base, inline] of [
      [one, {}],
      [{}, one],
      [one, one],
    ]) {
      writeFileSync(
        path,
        JSON.stringify({
          ...base,
          rules: { 'BP-005': false },
          output: { verbose: true },
          specVersion: '2025-11-25',
        })
      );
      const { config } = await resolveConfig(path, {
        ...inline,
        rules: { 'BP-006': 'error' },
        output: { color: false },
        discoverySpecVersion: '2026-07-28',
      });
      expect(config).toMatchObject({
        ...one,
        rules: { 'BP-005': false, 'BP-006': 'error' },
        output: { verbose: true, color: false },
        specVersion: '2025-11-25',
        discoverySpecVersion: '2026-07-28',
      });
    }
    await expect(resolveConfig(path, bad)).rejects.toThrow(
      /inline configuration.*policyVersion/s
    );
    writeFileSync(path, JSON.stringify(bad));
    await expect(resolveConfig(path, one)).rejects.toThrow(
      /c.json.*policyVersion/s
    );
    expect(
      (await resolveConfig(undefined, one, { discover: false })).filepath
    ).toBeNull();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
it('rejects before evaluation, discovery, model analysis or listen', async () => {
  const options = {
    config: { ...bad, llm: { enabled: true } },
    discoverConfig: false,
  };
  await expect(
    validate(
      [
        {
          name: 'sample',
          source: { type: 'file', location: 'sample', raw: {} },
          inputSchema: { type: 'object' },
        },
      ],
      options
    )
  ).rejects.toThrow(/policyVersion/);
  await expect(validateServer('unused', options)).rejects.toThrow(
    /policyVersion/
  );
  expect(() =>
    startServer({ config: { ...getDefaultConfig(), ...bad } })
  ).toThrow(/server.*policyVersion/s);
  expect(serve).not.toHaveBeenCalled();
  expect(executeRules).not.toHaveBeenCalled();
  expect(analyzeTools).not.toHaveBeenCalled();
  expect(fetchToolsFromServer).not.toHaveBeenCalled();
  startServer({ config: { ...getDefaultConfig(), ...one } });
  expect(serve).toHaveBeenCalledOnce();
  expect(() =>
    createApp({ config: { ...getDefaultConfig(), ...bad } })
  ).toThrow(/policyVersion/);
});

it('accepts the public version literal and rejects unsupported versions at compile time', () => {
  expect(mergeConfig({ policyVersion: 1 }).policyVersion).toBe(1);
  // @ts-expect-error Only version 1 is supported by the public configuration.
  expect(() => mergeConfig({ policyVersion: 2 })).toThrow(/policyVersion/);
});

it('checks host markers even when a shallow copy would omit them', () => {
  const hidden = Object.defineProperty(getDefaultConfig(), 'policyVersion', {
    value: 2,
  });
  const inherited = Object.assign(
    Object.create({ policyVersion: 2 }),
    getDefaultConfig()
  );
  for (const config of [hidden, inherited]) {
    expect(() => createApp({ config })).toThrow(/server.*policyVersion/s);
  }
});
