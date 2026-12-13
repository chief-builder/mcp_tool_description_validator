import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getDefaultConfig, validate } from '../dist/index.js';

const fields = (count) => ({
  inputSchema: {
    type: 'object',
    properties: Object.fromEntries(
      Array.from({ length: count }, (_, i) => [
        'filter_' + i,
        {
          type: 'string',
          maxLength: 40,
          description: 'Exact search filter for column ' + i + '.',
        },
      ])
    ),
  },
});
const deletion = (description, destructiveHint) => ({
  name: 'delete_order',
  description,
  annotations: { destructiveHint },
});
const pilot = [
  [
    'SCH-002',
    'specification',
    'error',
    'description',
    [
      [{ description: 3 }, 1],
      [{}, 0],
      [{ description: null }, 1],
      [{ description: undefined }, 0],
      [{ description: '' }, 0],
    ],
  ],
  [
    'BP-005',
    'governance',
    'warning',
    'inputSchema.properties',
    [
      [fields(11), 1],
      [fields(10), 0],
      [fields(0), 0],
    ],
  ],
  [
    'LLM-011',
    'heuristic',
    'suggestion',
    'description',
    [
      ...[false, true].flatMap((hint) => [
        [deletion('Order record.', hint), hint ? 2 : 1],
        [
          deletion(
            'Permanently deletes an order. Warning: this cannot be undone.',
            hint
          ),
          0,
        ],
        [deletion('Does not delete an order.', hint), 0],
        [deletion('', hint), 0],
        [deletion('Does not change the order.', hint), hint ? 2 : 1],
      ]),
      [{ annotations: { destructiveHint: true } }, 1],
      [{ name: 'create_order', description: 'Order record.' }, 0],
      [{ name: 'create_order', description: 'Order details.' }, 1],
      [{ name: 'create_order', description: 'Creates an order.' }, 0],
    ],
  ],
];
let runs = 0;
for (const [id, authority, severity, path, cases] of pilot) {
  assert.ok(Object.hasOwn(getDefaultConfig().rules, id), id);
  const record = readFileSync(
    new URL('../workflow/rules/' + id + '.md', import.meta.url),
    'utf8'
  );
  assert.ok(record.startsWith('# ' + id + ' '), id);
  assert.ok(
    record.includes('| ' + authority + ' | ' + severity + ' | ' + path + ' |'),
    id
  );
  for (const specVersion of ['2025-11-25', '2026-07-28']) {
    for (const profile of ['governance', 'compliance']) {
      const probe = async (patch, count, setting) => {
        const raw = {
          name: 'get_order',
          description: 'Get an order by reference.',
          ...fields(0),
          ...patch,
        };
        if (raw.description === undefined) delete raw.description;
        const tool = {
          ...raw,
          source: { type: 'file', location: 'synthetic.json', raw },
        };
        const result = await validate([tool], {
          discoverConfig: false,
          config: {
            specVersion,
            profile,
            rules: setting === undefined ? {} : { [id]: setting },
          },
        });
        const label = [
          id,
          specVersion,
          profile,
          setting ?? 'default',
          runs,
        ].join(' ');
        assert.ok(
          !result.issues.some(
            (x) => x.incomplete || x.message.includes('failed to execute')
          ),
          label
        );
        const matches = result.issues.filter((x) => x.id === id);
        assert.equal(matches.length, count, label);
        for (const issue of matches) {
          assert.deepEqual(
            [
              issue.provenance,
              issue.originalSeverity,
              issue.severity,
              issue.path,
            ],
            [authority, severity, setting ?? severity, path],
            label
          );
        }
        const spec = authority === 'specification';
        assert.equal(
          result.specificationStatus,
          spec && setting === false
            ? 'incomplete'
            : spec && count
              ? 'fail'
              : 'pass',
          label
        );
        assert.equal(
          result.valid,
          !(count && (setting ?? severity) === 'error'),
          label
        );
        runs++;
      };
      for (const [patch, count] of cases) await probe(patch, count);
      const [trigger, count] = cases[0];
      await probe(trigger, count, severity === 'error' ? 'warning' : 'error');
      await probe(trigger, 0, false);
    }
  }
  console.log(id, (cases.length + 2) * 4, 'checks passed');
}
console.log(runs, 'built API checks passed');
