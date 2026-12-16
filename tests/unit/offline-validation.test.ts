import childProcess from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import {
  createApp,
  createSnapshot,
  validateSnapshot,
  serializeSnapshot,
  getDefaultConfig,
} from '../../src/index.js';
import { fetchToolsFromServer } from '../../src/parsers/mcp-client.js';
import { analyzeTools } from '../../src/llm/analyzer.js';
import { executeRules } from '../../src/core/rule-engine.js';
vi.mock('../../src/parsers/mcp-client.js', async (original) => ({
  ...(await original<typeof import('../../src/parsers/mcp-client.js')>()),
  fetchToolsFromServer: vi.fn(),
}));
vi.mock('../../src/llm/analyzer.js', () => ({ analyzeTools: vi.fn() }));
vi.mock('../../src/core/rule-engine.js', { spy: true });
const legacy = '2025-11-25',
  modern = '2026-07-28';
const tool = { name: 'echo', inputSchema: { type: 'object' } };
const snap = createSnapshot(
  { tools: [tool, tool] },
  {
    specVersion: legacy,
    provenance: { kind: 'discovery', discoverySpecVersion: modern },
  }
);
const lock = { policyVersion: 1, lock: true } as const;
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const post = (
  app: ReturnType<typeof createApp>,
  body: unknown,
  contentType = 'application/json'
) =>
  app.request('/validate-snapshot', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
it('runs the pinned target offline from text or object, with stable duplicate labels', async () => {
  const spawn = vi.spyOn(childProcess, 'spawn').mockImplementation(() => {
    throw new Error('Unexpected spawn');
  });
  const network = vi.fn();
  vi.stubGlobal('fetch', network);
  for (const value of [snap, serializeSnapshot(snap)]) {
    const result = await validateSnapshot(value);
    expect(result.metadata).toMatchObject({
      mcpSpecVersion: legacy,
      configUsed: '',
      llmAnalysisUsed: false,
    });
    expect(result.metadata.serverEndpoint).toBeUndefined();
    expect(result.tools.map((t) => t.tool.source.location)).toEqual([
      'catalog/tools/0',
      'catalog/tools/1',
    ]);
  }
  expect(spawn).not.toHaveBeenCalled();
  expect(network).not.toHaveBeenCalled();
  expect(analyzeTools).not.toHaveBeenCalled();
  expect(fetchToolsFromServer).not.toHaveBeenCalled();
});
it('stops tampered data and conflicts before running rules', async () => {
  const options = { operatorPolicy: { ...lock, specVersion: modern } } as const;
  await expect(validateSnapshot(snap, options)).rejects.toThrow(/snapshot/i);
  await expect(
    validateSnapshot(snap, { config: { specVersion: modern } })
  ).rejects.toThrow(/snapshot/i);
  await expect(
    validateSnapshot({ ...snap, catalog: { tools: [] } })
  ).rejects.toThrow(/snapshot/i);
  await expect(
    validateSnapshot(snap, { config: { llm: { enabled: true } } } as any)
  ).rejects.toThrow(/snapshot/i);
  expect(executeRules).not.toHaveBeenCalled();
});
it('enforces HTTP limits, media type and envelope before evaluation', async () => {
  const app = createApp({ logger: () => {}, maxTools: 1 });
  const body = { snapshot: snap };
  expect((await post(app, body, 'application/jsonp')).status).toBe(415);
  expect((await post(app, body)).status).toBe(400);
  const small = { snapshot: createSnapshot({ tools: [] }) };
  expect(
    (await post(createApp({ logger: () => {}, maxBodyBytes: 20 }), small))
      .status
  ).toBe(413);
  for (const extra of [
    { operatorPolicy: lock },
    { clock: 0 },
    { tools: [] },
    { server: 'secret' },
    { config: { llm: null } },
    { config: { configPath: 'private' } },
  ]) {
    const r = await post(app, { ...small, ...extra });
    expect(r.status).toBe(400);
    expect(await r.text()).not.toMatch(/secret|private/);
  }
  expect(
    (
      await post(
        app,
        JSON.stringify(small).replace(
          '"snapshot":',
          '"snapshot":null,"snapshot":'
        )
      )
    ).status
  ).toBe(400);
  expect(executeRules).not.toHaveBeenCalled();
  expect((await post(app, small)).status).toBe(200);
});
it('preserves locked host authority, suppresses host model settings and recovers', async () => {
  const app = createApp({
    operatorPolicy: { ...lock, specVersion: legacy },
    logger: () => {},
  });
  expect(
    (
      await post(app, {
        snapshot: snap,
        config: { rules: { 'SEC-005': false } },
      })
    ).status
  ).toBe(400);
  const response = await post(app, { snapshot: snap });
  expect(response.status).toBe(200);
  expect(await response.json()).toHaveProperty('policyDecision');
  const host = createApp({
    config: {
      ...getDefaultConfig(),
      llm: {
        enabled: true,
        model: 'private',
        provider: 'openai',
        timeout: 100,
      },
    },
    logger: () => {},
  });
  const r = await post(host, { snapshot: createSnapshot({ tools: [tool] }) });
  expect(r.status).toBe(200);
  expect(await r.text()).not.toContain('private');
  expect(analyzeTools).not.toHaveBeenCalled();
});
