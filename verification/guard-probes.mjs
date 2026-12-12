import { createApp } from '../dist/index.js';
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
console.log(JSON.stringify(checks));
