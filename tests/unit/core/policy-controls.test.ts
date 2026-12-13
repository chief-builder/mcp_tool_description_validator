import { expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  validate,
  validateServer,
  createApp,
  getDefaultConfig,
  startServer,
} from '../../../src/index.js';
import { serve } from '@hono/node-server';
import { fetchToolsFromServer } from '../../../src/parsers/mcp-client.js';
import { analyzeTools } from '../../../src/llm/analyzer.js';
vi.mock('@hono/node-server', () => ({ serve: vi.fn() }));
vi.mock('../../../src/parsers/mcp-client.js', () => ({
  fetchToolsFromServer: vi.fn(),
}));
vi.mock('../../../src/llm/analyzer.js', () => ({ analyzeTools: vi.fn() }));
const lock = { lock: true, policyVersion: 1 } as const;
const options = { operatorPolicy: lock, discoverConfig: false };
it('fails closed before startup', () => {
  for (const policy of [
    null,
    Object.create(lock),
    { ...lock, rules: JSON.parse('{"__proto__":true}') },

    {},
    { ...lock, lock: false },
    { ...lock, policyVersion: 2 },
    { ...lock, output: {} },
    { ...lock, llm: {} },
    { ...lock, rules: { bogus: true } },
    { ...lock, rules: null },
  ]) {
    expect(() =>
      startServer({ operatorPolicy: policy as typeof lock })
    ).toThrow(/operator policy/i);
  }
  expect(serve).not.toHaveBeenCalled();
});
it('checks each layer before any discovery or model call', async () => {
  for (const config of [
    { profile: 'compliance' as const },
    { rules: { 'SEC-005': false } },
    { specVersion: '2025-11-25' as const },
    { discoverySpecVersion: '2025-11-25' as const },
  ]) {
    await expect(
      validateServer('unused', { ...options, config })
    ).rejects.toThrow(/conflict/i);
    await expect(
      validate([], {
        ...options,
        config: { ...config, llm: { enabled: true } },
      })
    ).rejects.toThrow(/conflict/i);
  }
  expect(fetchToolsFromServer).not.toHaveBeenCalled();
  expect(analyzeTools).not.toHaveBeenCalled();
  const dir = mkdtempSync(join(tmpdir(), 'controls-'));
  try {
    const configPath = join(dir, 'config.json');
    writeFileSync(configPath, JSON.stringify({ profile: 'compliance' }));
    await expect(
      validate([], {
        ...options,
        configPath,
        config: { profile: 'governance' },
      })
    ).rejects.toThrow(/conflict.*profile/i);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
it('snapshots operator rules and rejects forged authority without affecting follow-up requests', async () => {
  const operatorPolicy = { ...lock, rules: { 'SEC-005': false } };
  const app = createApp({ operatorPolicy, logger: () => {} });
  operatorPolicy.rules['SEC-005'] = true;
  const send = (body: object) =>
    app.request('/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: [], ...body }),
    });
  for (const body of [
    { operatorPolicy: lock },
    { config: { rules: JSON.parse('{"__proto__":true}') } },
    { policy: 'x' },
    { lock: false },
    { exceptions: [] },
    { config: { lock: true } },
    { config: { rules: { 'SEC-005': true } } },
    { config: { profile: 'compliance' } },
    { config: { llm: null } },
  ]) {
    expect((await send(body)).status).toBe(400);
  }
  expect(
    (
      await send({
        config: { rules: { 'SEC-005': 'off' }, output: { verbose: true } },
      })
    ).status
  ).toBe(200);
  expect(() =>
    createApp({
      operatorPolicy: { ...lock, profile: 'compliance' },
      config: getDefaultConfig(),
    })
  ).toThrow(/conflict/i);
});
