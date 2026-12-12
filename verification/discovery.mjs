// Exercise the built client over loopback HTTP and an actual child process.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { fetchToolsFromServer } from '../dist/index.js';

const cap = 8 * 1024 * 1024;
const cases = [
  ['bytes', cap - 1, 1],
  ['bytes', cap, 1],
  ['bytes', cap + 1, /8388608 bytes|frame exceeds byte limit/],
  ['tools', 9999, 9999],
  ['tools', 10000, 10000],
  ['tools', 10001, /exceeded 10000 tools/],
  ['pages', 99, 99],
  ['pages', 100, 100],
  ['pages', 101, /exceeded 100 pages/],
  ['cycle', 0, /repeated a pagination cursor/],
];
function response([kind, n], req) {
  assert.equal(req.method, 'tools/list');
  const id = req.id;
  assert.equal(req.params.cursor, id === 1 ? undefined : String(id - 1));
  const result = {
    resultType: 'complete',
    cacheScope: 'public',
    ttlMs: 0,
    tools: [],
  };
  const count = kind === 'tools' ? (id === 1 ? 9998 : n - 9998) : 1;
  for (let i = 0; i < count; i++)
    result.tools.push({
      name: 'tool_' + id + '_' + i,
      inputSchema: { type: 'object' },
    });
  if (kind === 'cycle') result.nextCursor = '1';
  else if ((kind === 'tools' && id === 1) || (kind === 'pages' && id < n))
    result.nextCursor = String(id);
  const body = JSON.stringify({ jsonrpc: '2.0', id, result });
  // JSON permits trailing whitespace. Count bytes excluding the stdio newline.
  return kind === 'bytes' ? body.padEnd(n) : body;
}
if (process.argv[2] === 'fixture') {
  for await (const line of createInterface({ input: process.stdin })) {
    process.stdout.write(
      response(cases[Number(process.argv[3])], JSON.parse(line)) + '\n'
    );
  }
} else {
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = response(cases[Number(req.url.slice(1))], JSON.parse(body));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.write(data.slice(0, 75));
    res.end(data.slice(75));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const results = [];
  try {
    for (const transport of ['http', 'stdio']) {
      for (const [i, [kind, n, expected]] of cases.entries()) {
        const probe = process.argv[2] === '--probe';
        if (probe && process.argv[3] !== transport + '-' + kind + '-' + n)
          continue;
        const endpoint =
          transport === 'http'
            ? 'http://127.0.0.1:' + server.address().port + '/' + i
            : '"' +
              process.execPath +
              '" "' +
              fileURLToPath(import.meta.url) +
              '" fixture ' +
              i;
        const pending = fetchToolsFromServer({
          server: endpoint,
          specVersion: '2026-07-28',
          timeout: 15000,
        });
        if (probe && expected instanceof RegExp) {
          const accepted = await pending.then(
            (tools) => tools.length,
            (error) => {
              assert.match(error.message, expected);
              return null;
            }
          );
          results.push({ transport, kind, n, accepted });
          continue;
        }
        if (expected instanceof RegExp) await assert.rejects(pending, expected);
        else assert.equal((await pending).length, expected);
        results.push({ transport, kind, n, expected: String(expected) });
      }
    }
    assert.equal(results.length, process.argv[2] === '--probe' ? 1 : 20);
    console.log(JSON.stringify(results, null, 2));
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
