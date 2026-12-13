// Black-box presence/absence probes. No imports from src or the project's test helpers.
import { validate } from '../dist/index.js';
import { readFileSync } from 'node:fs';
import { cases, toolsFor } from './rule-inputs.mjs';
const rows = [];
for (const { id, problem, control, meaning } of [...cases].sort((a, b) =>
  a.id.localeCompare(b.id)
)) {
  const out = [];
  for (const set of [problem, control]) {
    const tools = toolsFor(set);
    const r = await validate(tools, {
      discoverConfig: false,
      config: { specVersion: '2026-07-28', profile: 'governance' },
    });
    if (r.issues.some((x) => x.message.includes('failed to execute')))
      throw Error('Rule crashed in ' + id);
    out.push(r.issues.filter((x) => x.id === id));
  }
  const f = out[0][0];
  rows.push({
    id,
    meaning,
    trigger: out[0].length,
    control: out[1].length,
    authority: f?.provenance,
    severity: f?.severity,
    pass: !!f && !out[1].length,
  });
}
const ids = [
  ...readFileSync('docs/RULES.md', 'utf8').matchAll(/^### ([A-Z]+-\d+):/gm),
]
  .map((m) => m[1])
  .sort();
if (rows.length !== 57 || rows.map((x) => x.id).join() !== ids.join())
  throw Error('Check rule inventory');
console.log(JSON.stringify(rows, null, 2));
if (rows.some((x) => !x.pass)) process.exitCode = 1;
