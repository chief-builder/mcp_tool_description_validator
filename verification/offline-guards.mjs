import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, createSnapshot, validateSnapshot } from '../dist/index.js';
const app = createApp({ logger: () => {} });
const echo = { name: 'echo', inputSchema: { type: 'object' } };
const snapshot = createSnapshot({ tools: [echo] });
const body = { snapshot };
async function status(data, media = 'application/json', server = app) {
  const r = await server.request('/validate-snapshot', {
    method: 'POST',
    headers: { 'content-type': media, 'content-length': '1' },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });
  if (r.status !== 200) assert.doesNotMatch(await r.text(), /PRIVATE/);
  return r.status;
}
const nested = (n) => ({
  snapshot: createSnapshot({
    tools: [],
    extra: Array.from({ length: n }).reduce((x) => [x], []),
  }),
});
const counted = (n) => ({
  snapshot: createSnapshot({ tools: [], extra: Array(n).fill(0) }),
});
const sized = JSON.stringify(body).padEnd(1024 * 1024);
const batch = (n) => ({
  snapshot: createSnapshot({
    tools: Array.from({ length: n }, (_, i) => ({ ...echo, name: 'echo' + i })),
  }),
});
const checks = {
  offlineObject: async () =>
    (await status({ snapshot: { ...snapshot, catalog: { tools: [] } } })) ===
    400,
  offlineTarget: async () =>
    (await status({ ...body, config: { specVersion: '2025-11-25' } })) === 400,
  offlineAuthority: async () =>
    (await status({ ...body, operatorPolicy: 'PRIVATE' })) === 400,
  offlineConfig: async () =>
    (await status({ ...body, config: { llm: null } })) === 400,
  offlineBytes: async () =>
    (await status(sized)) === 200 && (await status(sized + ' ')) === 413,
  offlineDepth: async () =>
    (await status(nested(60))) === 200 && (await status(nested(61))) === 400,
  offlineCount: async () =>
    (await status(counted(49990))) === 200 &&
    (await status(counted(49991))) === 400,
  offlineTools: async () => {
    const small = createApp({ maxTools: 1, logger: () => {} });
    return (
      (await status(body, undefined, small)) === 200 &&
      (await status(batch(2), undefined, small)) === 400
    );
  },
  offlineMedia: async () => (await status(body, 'application/jsonp')) === 415,
  offlineSource: async () =>
    (await validateSnapshot(snapshot)).tools[0].tool.source.location ===
    'catalog/tools/0',
  offlineAmbient: async () => {
    const cwd = process.cwd(),
      dir = mkdtempSync(join(tmpdir(), 'offline-config-'));
    try {
      writeFileSync(
        join(dir, 'mcp-validate.config.json'),
        '{"profile":"compliance"}'
      );
      process.chdir(dir);
      return (
        (await validateSnapshot(snapshot)).metadata.validationProfile ===
        'governance'
      );
    } finally {
      process.chdir(cwd);
      rmSync(dir, { recursive: true, force: true });
    }
  },
  offlineLock: async () => {
    const locked = createApp({
      operatorPolicy: { policyVersion: 1, lock: true },
      logger: () => {},
    });
    const legacy = createSnapshot(
      { tools: [echo] },
      { specVersion: '2025-11-25' }
    );
    return (await status({ snapshot: legacy }, undefined, locked)) === 400;
  },
};
const target = process.argv[2],
  results = {};
for (const key of target ? [target] : Object.keys(checks))
  results[key] = await checks[key]();
if (!target) {
  assert.ok(Object.values(results).every(Boolean), JSON.stringify(results));
  assert.equal(await status(batch(1000)), 200);
  assert.equal(await status(batch(1001)), 400);
  assert.equal(await status(body), 200);
}
console.log(JSON.stringify(results));
