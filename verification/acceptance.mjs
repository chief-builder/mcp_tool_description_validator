// Independent black-box reconstruction of the historical F01-F20 and local N gates.
import {
  validateFile,
  validate,
  createApp,
  getDefaultConfig,
  formatSarifOutput,
} from '../dist/index.js';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
const rows = {};
const check = (id, ok) => {
  rows[id] = ok ? 'pass' : 'fail';
};
const app = createApp({ logger: () => {} });
const post = (body) =>
  app.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const cli = (...args) =>
  spawnSync(process.execPath, ['bin/mcp-validate.js', ...args], {
    encoding: 'utf8',
    timeout: 8000,
  });
const file = 'examples/needs-work-tools.json';
for (const [i, f] of [
  'single-tool.json',
  'manifest.yaml',
  'bare-array.json',
].entries()) {
  const v = await validateFile('tests/fixtures/' + f, {
    discoverConfig: false,
  });
  check(
    'F0' + (i + 1),
    v.tools.length > 0 &&
      v.tools.every((t) => t.tool.source.location.endsWith(f))
  );
}
check('F04', Object.keys(getDefaultConfig().rules).length === 57);
const r = await validateFile(file, { discoverConfig: false });
const p = await validateFile(file, {
  discoverConfig: false,
  config: { profile: 'compliance' },
});
const ids = (x) =>
  x.issues
    .map((i) => [i.tool, i.id, i.path])
    .sort()
    .join();
check(
  'F05',
  r.issues.length &&
    r.issues.every((i) => i.provenance) &&
    r.summary.maturityScore >= 0 &&
    r.summary.maturityScore <= 100
);
check('F06', ids(r) === ids(p) && p.valid && !r.valid);
const disabled = await validateFile(file, {
  discoverConfig: false,
  config: { rules: { 'SEC-001': false } },
});
check(
  'F07',
  r.issues.some((i) => i.id === 'SEC-001') &&
    !disabled.issues.some((i) => i.id === 'SEC-001')
);
check('F08', cli(file, '--ci').status === 1);
check(
  'F09',
  cli(file).stdout.includes('Summary:') &&
    JSON.parse(cli(file, '--format', 'json').stdout).issues.length > 0
);
const t = {
  name: 'get_order',
  inputSchema: { type: 'object', properties: {} },
};
check('F10', (await app.request('/health')).status === 200);
check(
  'F11',
  (await (await post({ tools: [t] })).json()).summary?.totalTools === 1
);
const rejects = (...args) => {
  const r = cli(file, ...args);
  return r.status > 0 && !r.error;
};
check('F12', rejects('--rule', 'FAKE-001=off'));
check('F13', rejects('--format', 'unknown'));
check('F14', rejects('--rule', 'SCH-001=oops'));
check('F15', rejects('--server', 'invalid-unused-source'));
let rejected = false;
try {
  await validate([], {
    discoverConfig: false,
    config: { profile: 'impossible' },
  });
} catch (e) {
  rejected = /profile/.test(e.message);
}
check('F16', rejected);
check(
  'F17',
  JSON.parse(formatSarifOutput(r)).runs[0].results.every((i) =>
    i.locations[0].physicalLocation?.artifactLocation.uri.endsWith(
      'needs-work-tools.json'
    )
  )
);
for (const [i, v] of ['{', 'null', { tools: [null] }].entries())
  check('F' + (18 + i), (await post(v)).status === 400);
check(
  'N01',
  (await post({ tools: [], text: 'x'.repeat(1048576) })).status === 413
);
check('N02', (await post({ tools: Array(1001).fill(t) })).status === 400);
check(
  'N03',
  (await post({ tools: [t], config: { llm: { enabled: false } } })).status ===
    400
);
let deep = {};
for (let i = 0; i < 70; i++) deep = { nested: deep };
check('N04', (await post({ tools: [{ ...t, _meta: deep }] })).status === 400);
check(
  'N05',
  !(
    await app.request('/health', {
      headers: { Origin: 'https://example.invalid' },
    })
  ).headers.has('access-control-allow-origin')
);
const hundred = Array.from({ length: 100 }, (_, i) => ({
  ...t,
  name: 'get_order_' + i,
  inputSchema: structuredClone(t.inputSchema),
  source: { type: 'file', location: 'bench.json', raw: t },
}));
const samples = [];
for (let i = 0; i < 6; i++) {
  const start = performance.now();
  await validate(hundred, { discoverConfig: false });
  if (i) samples.push(Number((performance.now() - start).toFixed(2)));
}
const median = [...samples].sort((a, b) => a - b)[2];
check('N10', median <= 25);
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      platform: process.platform,
      rows,
      samples,
      median,
    },
    null,
    2
  )
);
if (Object.values(rows).includes('fail')) process.exitCode = 1;
