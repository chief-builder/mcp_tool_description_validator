// Both revisions, two pages and one failing cursor control per transport.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import {
  snapshotFromServer,
  parseSnapshot,
  serializeSnapshot,
} from '../dist/index.js';
const legacy = '2025-11-25',
  modern = '2026-07-28';
function reply(req, scenario) {
  if (req.id === undefined) {
    assert.equal(req.method, 'notifications/initialized');
    return;
  }
  const send = (result) => ({ jsonrpc: '2.0', id: req.id, result });
  if (req.method === 'initialize')
    return send({
      protocolVersion: legacy,
      capabilities: { tools: {} },
      serverInfo: { name: 'private-peer', version: '1' },
    });
  assert.equal(req.method, 'tools/list');
  const page = req.params?.cursor ? 2 : 1;
  return send({
    ttlMs: 0,
    resultType: 'complete',
    cacheScope: 'public',
    tools: [
      {
        name: 'echo',
        inputSchema: { type: 'object' },
        'x-extension': { page },
      },
    ],
    nextCursor: page === 1 || scenario === 'cycle' ? 'next' : undefined,
  });
}
if (process.argv[2] === 'peer') {
  const timer = setTimeout(() => process.exit(2), 15000);
  try {
    for await (const line of createInterface({ input: process.stdin })) {
      const response = reply(JSON.parse(line), process.argv[3]);
      if (response) console.log(JSON.stringify(response));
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
    for await (const chunk of req) body += chunk;
    const response = reply(JSON.parse(body), req.url.slice(1));
    if (!response) res.writeHead(202).end();
    else
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify(response));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    for (const discoverySpecVersion of [legacy, modern])
      for (const mode of ['http', 'stdio'])
        for (const scenario of ['complete', 'cycle']) {
          const peer =
            mode === 'http'
              ? 'http://127.0.0.1:' + server.address().port + '/' + scenario
              : '"' +
                process.execPath +
                '" "' +
                fileURLToPath(import.meta.url) +
                '" peer ' +
                scenario;
          const pending = snapshotFromServer(peer, {
            discoverySpecVersion,
            timeout: 5000,
          });
          if (scenario === 'cycle')
            await assert.rejects(pending, /Invalid snapshot discovery/);
          else {
            const text = serializeSnapshot(await pending);
            const snapshot = parseSnapshot(text);
            assert.deepEqual(snapshot.provenance, {
              kind: 'discovery',
              discoverySpecVersion,
            });
            assert.equal(snapshot.specVersion, modern);
            assert.deepEqual(
              snapshot.catalog.tools.map((t) => t['x-extension'].page),
              [1, 2]
            );
            assert.ok(
              !text.includes('private-peer') &&
                !text.includes('127.0.0.1') &&
                !text.includes('snapshot-live.mjs')
            );
          }
          console.log(discoverySpecVersion, mode, scenario, 'passed');
        }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
