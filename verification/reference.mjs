// Offline, externally sourced expectations for selected Tool shape constraints.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const hashes = {
  '2025-11-25':
    '268a5f82ba70fd7e4b6dc4aa1e64f116f74b4d0edcb69dc046829c79dd4e97e7',
  '2026-07-28':
    '2e3a8972df2154523045cd33e388f8856b3505cbcd7d38d048f3cd3cf6c5d937',
};
import Ajv from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
import { validate } from '../dist/index.js';
const icon = { src: 'https://example.org/icon.png' };
const cases = [
  {},
  { description: 7 },
  { title: 3 },
  { _meta: [] },
  { annotations: { title: false } },
  { annotations: { openWorldHint: 'true' } },
  { annotations: { readOnlyHint: true } },
  { icons: [icon] },
  { icons: [{}] },
  { icons: [{ ...icon, sizes: [4] }] },
  { icons: [{ ...icon, theme: 'blue' }] },
  { icons: [{ ...icon, mimeType: 5 }] },
  { icons: [{ ...icon, theme: 'light' }] },
  { inputSchema: { type: 'string' } },
  { outputSchema: { type: 'string' } },
  { outputSchema: {} },
  { outputSchema: { type: 'object' } },
  { execution: 9 },
  { execution: { taskSupport: 'unknown' } },
  { execution: { taskSupport: 'optional' } },
  ...['inputSchema', 'outputSchema'].flatMap((f) =>
    [true, false, { type: 'boolean' }].map((t) => ({
      [f]: { type: 'object', properties: { flag: t } },
    }))
  ),
];
for (const specVersion of ['2025-11-25', '2026-07-28']) {
  const bytes = readFileSync(
    join(process.argv[2] ?? '.', 'ref-' + specVersion + '.json')
  );
  if (createHash('sha256').update(bytes).digest('hex') !== hashes[specVersion])
    throw Error('Review upstream change for ' + specVersion);
  const schema = JSON.parse(bytes);
  const check = new Ajv({ strict: false, validateFormats: false }).compile({
    $defs: schema.$defs,
    $ref: '#/$defs/Tool',
  });
  let misses = 0;
  for (const c of cases) {
    const raw = { name: 'get_order', inputSchema: { type: 'object' }, ...c };
    const expected = check(raw);
    const r = await validate(
      [{ ...raw, source: { raw, type: 'file', location: 'reference.json' } }],
      { config: { specVersion }, discoverConfig: false }
    );
    if (r.specificationStatus !== (expected ? 'pass' : 'fail')) {
      console.log(
        specVersion,
        c,
        expected,
        r.specificationStatus,
        check.errors?.[0]
      );
      misses++;
    }
  }
  if (misses) process.exitCode = 1;
  console.log({ specVersion, total: cases.length, misses });
}
