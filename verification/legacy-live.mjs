// Real SDK client against a synthetic two-page server. No tool invocation.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { fetchToolsFromServer, validate } from '../dist/index.js';
const specVersion = '2025-11-25';
function reply(req, scenario) {
  if (req.id === undefined) {
    assert.equal(req.method, 'notifications/initialized');
    return;
  }
  const result = (data) => ({ jsonrpc: '2.0', id: req.id, result: data });
  if (req.method === 'initialize')
    return result({
      protocolVersion: specVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'catalog', version: '1' },
    });
  assert.equal(req.method, 'tools/list');
  const second = req.params?.cursor === 'next';
  const tool = {
    name: second ? 'second' : 'first',
    inputSchema: {
      type: 'object',
      properties: {
        flag: second && scenario === 'invalid' ? true : { type: 'boolean' },
      },
    },
  };
  return result({
    tools: [tool],
    nextCursor: second && scenario !== 'cycle' ? undefined : 'next',
  });
}
if (process.argv[2] === 'fixture') {
  const timer = setTimeout(() => process.exit(2), 15000);
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const data = reply(JSON.parse(line), process.argv[3]);
      if (data) console.log(JSON.stringify(data));
    }
  } finally {
    clearTimeout(timer);
  }
} else {
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }
    let body = '';
    for await (const part of req) body += part;
    const data = reply(JSON.parse(body), req.url.slice(1));
    if (!data) {
      res.writeHead(202).end();
      return;
    }
    res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify(data));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    for (const mode of ['http', 'stdio']) {
      for (const scenario of ['complete', 'cycle', 'invalid']) {
        const peer =
          mode === 'http'
            ? 'http://127.0.0.1:' + server.address().port + '/' + scenario
            : '"' +
              process.execPath +
              '" "' +
              fileURLToPath(import.meta.url) +
              '" fixture ' +
              scenario;
        const pending = fetchToolsFromServer({
          server: peer,
          specVersion,
          timeout: 5000,
        });
        if (scenario === 'cycle')
          await assert.rejects(pending, /repeated a pagination cursor/);
        else if (scenario === 'invalid') {
          await assert.rejects(pending, (error) =>
            error.issues?.some(
              (issue) =>
                issue.path.join('.') === 'tools.0.inputSchema.properties.flag'
            )
          );
        } else {
          const tools = await pending;
          assert.deepEqual(
            tools.map((t) => t.name),
            ['first', 'second']
          );
          for (const tool of tools) {
            const r = await validate([tool], {
              discoverConfig: false,
              config: { specVersion },
            });
            assert.equal(r.specificationStatus, 'pass');
          }
        }
        console.log(mode, scenario, 'passed');
      }
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
