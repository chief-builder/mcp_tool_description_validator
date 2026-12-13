import assert from 'node:assert/strict';
import { validate } from '../dist/index.js';
import { contracts } from './finding-contracts.mjs';
import { cases, siblings, toolsFor } from './rule-inputs.mjs';

const legacy = '2025-11-25';
const modern = '2026-07-28';
const modernOnly = new Set(['SCH-009', 'SCH-010', 'SEC-011']);
const legacyMetadata = new Set([
  'output-root',
  'input-property',
  'output-property',
  'execution',
  'task-support',
]);
const limited = new Set([
  'input-depth',
  'output-depth',
  'input-dialect',
  'output-dialect',
]);

function targets(id, key, rows) {
  const row = rows.find((r) => r[3] === key);
  assert.ok(row, id + ' unknown example ' + key);
  const at = (r, path) => [r[0], r[1], path, ...r.slice(3)];
  if (id === 'NAM-006' && key === 'mixed') return rows;
  if (id === 'BP-006')
    return ['home', 'work'].map((name) =>
      at(row, row[2].replace('{location}', name))
    );
  if (id === 'LLM-008') {
    const parameter = key === 'name' ? 'data' : 'city';
    return (key === 'name' ? rows : [row]).map((r) =>
      at(r, r[2].replace('{parameter}', parameter))
    );
  }
  return [row];
}

function checkHits(issues, expected, profile, setting, label) {
  const unmatched = [...issues];
  for (const [authority, original, path, key, fragment, match] of expected) {
    const index = unmatched.findIndex(
      (x) =>
        (x.path ?? '(tool)') === path &&
        (match === 'exact'
          ? x.message === fragment
          : !fragment || x.message.includes(fragment))
    );
    assert.ok(index >= 0, label + ' missing ' + key + ' at ' + path);
    const [hit] = unmatched.splice(index, 1);
    const downgrade =
      profile === 'compliance' &&
      authority !== 'specification' &&
      original === 'error';
    assert.deepEqual(
      [hit.provenance, hit.originalSeverity, hit.severity, !!hit.incomplete],
      [
        authority,
        original,
        setting ?? (downgrade ? 'warning' : original),
        limited.has(key),
      ],
      label + ' ' + key
    );
  }
  assert.equal(unmatched.length, 0, label + ' unexpected findings');
}

export async function verifyMatrix() {
  const inputs = [
    ...cases.filter((c) => Object.hasOwn(contracts, c.id)),
    ...siblings,
  ];
  const seen = new Set();
  let runs = 0;
  let substitutions = 0;
  for (const { id, key = contracts[id][0][3], problem, control } of inputs) {
    const label = id + '/' + key;
    assert.ok(!seen.has(label), 'Repeated input ' + label);
    seen.add(label);
    const rows = contracts[id];
    const wanted = targets(id, key, rows);
    const override = wanted.some((r) => r[1] === 'error') ? 'warning' : 'error';
    for (const specVersion of [legacy, modern]) {
      const applicable = specVersion === modern || !modernOnly.has(id);
      const active =
        applicable &&
        !(
          id === 'SCH-011' &&
          legacyMetadata.has(key) &&
          specVersion !== legacy
        );
      for (const profile of ['governance', 'compliance']) {
        for (const [mode, input, setting] of [
          ['control', control],
          ['trigger', problem],
          ['override', problem, override],
          ['disabled', problem, false],
        ]) {
          const ctx = [label, specVersion, profile, mode].join(' ');
          const result = await validate(toolsFor(input), {
            discoverConfig: false,
            config: {
              specVersion,
              profile,
              rules: setting === undefined ? {} : { [id]: setting },
            },
          });
          const hits = result.issues.filter((x) => x.id === id);
          assert.ok(
            !result.issues.some((x) => x.message.includes('failed to execute')),
            ctx + ' crashed'
          );
          checkHits(
            hits,
            active && mode !== 'control' && setting !== false ? wanted : [],
            profile,
            setting,
            ctx
          );
          // Replay real findings against every sibling on the same field.
          // A correct count or shared severity must not mask a wrong message.
          if (active && mode === 'trigger' && profile === 'governance') {
            for (const row of wanted) {
              for (const sibling of rows) {
                if (row[2] !== sibling[2] || row[3] === sibling[3]) continue;
                const swapped = wanted.map((r) => (r === row ? sibling : r));
                assert.throws(
                  () => checkHits(hits, swapped, profile, setting, ctx),
                  / missing /,
                  ctx + ' also matched ' + sibling[3]
                );
                substitutions++;
              }
            }
          }
          const skipped =
            applicable &&
            setting === false &&
            rows.some((r) => r[0] === 'specification');
          assert.deepEqual(
            result.skippedSpecificationRules,
            skipped ? [id] : [],
            ctx
          );
          // Sibling rules can legitimately fail the same input.
          const failed = result.issues.some(
            (x) =>
              x.provenance === 'specification' &&
              x.originalSeverity === 'error' &&
              !x.incomplete
          );
          const incomplete = skipped || result.issues.some((x) => x.incomplete);
          assert.equal(
            result.specificationStatus,
            failed ? 'fail' : incomplete ? 'incomplete' : 'pass',
            ctx
          );
          assert.equal(
            result.valid,
            !result.issues.some((x) => x.severity === 'error'),
            ctx
          );
          runs++;
        }
      }
    }
  }
  assert.equal(runs, 1664, 'Unexpected expansion matrix size');
  const required = Object.entries(contracts).flatMap(([id, rows]) =>
    rows.map((r) => id + '/' + r[3])
  );
  assert.equal(required.length, 104, 'Review any change in finding coverage');
  assert.deepEqual(
    [...seen].sort(),
    required.sort(),
    'Unpaired finding records'
  );
  assert.equal(substitutions, 102, 'Review same-field coverage');
  console.log(substitutions, 'same-field substitutions rejected');
  console.log(
    runs,
    'additional API checks passed for',
    seen.size,
    'finding keys'
  );
}
