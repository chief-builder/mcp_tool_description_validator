import { verifyMatrix } from './record-matrix.mjs';
import assert from 'node:assert/strict';
import { checkWarnings, verifyRecords } from './record-checks.mjs';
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
    ['type'],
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
    ['count'],
  ],
  [
    'LLM-011',
    'heuristic',
    'suggestion',
    'description',
    [
      ...[false, true].flatMap((hint) => [
        [deletion('Order record.', hint), hint ? ['name', 'hint'] : ['name']],
        [
          deletion(
            'Permanently deletes an order. Warning: this cannot be undone.',
            hint
          ),
          [],
        ],
        [deletion('Does not delete an order.', hint), []],
        [deletion('', hint), []],
        [
          deletion('Does not change the order.', hint),
          hint ? ['name', 'hint'] : ['name'],
        ],
      ]),
      [{ annotations: { destructiveHint: true } }, ['hint']],
      [{ name: 'create_order', description: 'Order record.' }, []],
      [{ name: 'create_order', description: 'Order details.' }, ['name']],
      [{ name: 'create_order', description: 'Creates an order.' }, []],
    ],
    ['name', 'hint'],
  ],
];
verifyRecords(pilot, getDefaultConfig().rules);
let runs = 0;
for (const [id, authority, severity, path, cases] of pilot) {
  const start = runs;
  for (const specVersion of ['2025-11-25', '2026-07-28']) {
    for (const profile of ['governance', 'compliance']) {
      const probe = async (patch, expected, setting) => {
        const count = id === 'LLM-011' ? expected.length : expected;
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
        if (id === 'LLM-011') checkWarnings(matches, raw.name, expected);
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
      for (const [patch, expected] of cases) {
        await probe(patch, expected);
        if (id === 'LLM-011' ? expected.length : expected) {
          await probe(
            patch,
            expected,
            severity === 'error' ? 'warning' : 'error'
          );
          await probe(patch, id === 'LLM-011' ? [] : 0, false);
        }
      }
    }
  }
  console.log(id, runs - start, 'checks passed');
}
assert.equal(runs, 160, 'Unexpected pilot coverage');
console.log(runs, 'built API checks passed');

await verifyMatrix();
