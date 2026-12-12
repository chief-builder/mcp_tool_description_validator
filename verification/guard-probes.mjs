import { readdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enableLLM } from '../dist/cli.js';
import {
  createApp,
  fetchToolsFromServer,
  getDefaultConfig,
} from '../dist/index.js';
const app = createApp({ logger: () => {} });
const checks = {};
const send = async (extra) =>
  app.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tools: [], extra }),
  });
let nested = {};
for (let i = 0; i < 62; i++) nested = { child: nested };
checks.depthControl = (await send(nested)).status === 200;
checks.depth = (await send({ child: nested })).status === 400;
checks.countControl = (await send(Array(49997).fill(0))).status === 200;
checks.count = (await send(Array(49998).fill(0))).status === 400;

// Offline probes only. Dummy settings never reach a provider.
const dist = new URL('../dist/', import.meta.url);
const chunk = readdirSync(dist).find(
  (name) => name.startsWith('chunk-') && name.endsWith('.js')
);
const { resolveConfig } = await import(new URL(chunk, dist));
const synthetic = {
  enabled: false,
  provider: 'anthropic',
  model: 'fixture',
  apiKey: 'synthetic',
  baseUrl: 'https://example.invalid',
  timeout: 1000,
};
const dir = mkdtempSync(join(tmpdir(), 'config-probe-'));
try {
  const file = join(dir, 'config.json');
  writeFileSync(file, JSON.stringify({ llm: synthetic }));
  const cli = enableLLM(synthetic, 'openai');
  const library = (await resolveConfig(file, { llm: { provider: 'openai' } }))
    .config.llm;
  checks.switchControl =
    enableLLM(synthetic, 'anthropic').apiKey === synthetic.apiKey &&
    (await resolveConfig(file, { llm: { provider: 'anthropic' } })).config.llm
      .baseUrl === synthetic.baseUrl;
  for (const [name, result] of Object.entries({ cli, library })) {
    checks[name + 'Key'] = result.apiKey === undefined;
    checks[name + 'URL'] = result.baseUrl === undefined;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const oldFetch = globalThis.fetch;
try {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw Error('Network disabled in offline fixture');
  };
  const http = createApp({
    logger: () => {},
    config: { ...getDefaultConfig(), llm: { ...synthetic, enabled: true } },
  });
  const raw = {
    name: 'get_order',
    inputSchema: { type: 'object' },
    source: {
      raw: {
        name: 'other',
        outputSchema: {
          type: 'object',
          properties: { id: { type: 'string', description: 'Identifier' } },
        },
      },
    },
  };
  const response = await http.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tools: [raw] }),
  });
  const result = await response.json();
  checks.noModel =
    calls === 0 &&
    result.metadata.llmAnalysisUsed === false &&
    !result.metadata.llmAnalysisError;
  checks.source =
    result.tools[0].tool.source.raw.name === 'get_order' &&
    result.issues.some(
      (issue) =>
        issue.id === 'BP-009' && issue.message.includes('missing outputSchema')
    );
  for (const cycle of [false, true]) {
    const signals = [];
    globalThis.fetch = async (_url, options) => {
      const { id } = JSON.parse(options.body);
      signals.push(options.signal);
      return Response.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [],
          ttlMs: 0,
          cacheScope: 'public',
          nextCursor: id === 1 || (cycle && id === 2) ? 'same' : undefined,
        },
      });
    };
    let rejected = false;
    try {
      await fetchToolsFromServer({
        server: 'https://example.invalid',
        specVersion: '2026-07-28',
        timeout: 1500,
      });
    } catch (error) {
      if (!cycle || !error.message.includes('repeated a pagination cursor'))
        throw error;
      rejected = true;
    }
    if (cycle) checks.cycle = rejected && signals.length === 2;
    else
      checks.deadline =
        signals.length === 2 &&
        signals[0] instanceof AbortSignal &&
        signals[0] === signals[1];
  }
} finally {
  globalThis.fetch = oldFetch;
}
console.log(JSON.stringify(checks));
