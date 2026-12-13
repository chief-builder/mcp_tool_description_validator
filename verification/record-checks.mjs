import { contracts } from './finding-contracts.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const directory = new URL('../workflow/rules/', import.meta.url);
const task = new URL(
  '../workflow/tasks/traceable-rules/README.md',
  import.meta.url
);

// The public API has no per-path code. Fail closed if wording changes.
const messages = {
  name: 'appears to have side effects but description does not mention them',
  hint: 'is marked as destructive but description does not warn about this',
};

export function checkWarnings(issues, tool, expected) {
  const wanted = expected.map((key) => {
    assert.ok(Object.hasOwn(messages, key), 'Unknown LLM-011 path');
    return "Tool '" + tool + "' " + messages[key];
  });
  assert.deepEqual(
    issues.map((x) => x.message).sort(),
    wanted.sort(),
    'LLM-011 warning identity'
  );
}

function checkInventory(text, registry) {
  const ids = [];
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const start = lines.indexOf('| Family | Count | Active IDs |');
  assert.ok(
    start >= 0 && lines[start + 1] === '|---|---:|---|',
    'Inventory table'
  );
  const rows = lines.slice(start + 2, lines.indexOf('', start + 2));
  const families = new Set();
  for (const row of rows) {
    const [, family, count, values, end, ...rest] = row
      .split('|')
      .map((s) => s.trim());
    assert.ok(end === '' && !rest.length, 'Inventory columns');
    assert.ok(!families.has(family), 'Duplicate inventory family');
    families.add(family);
    const group = values.split(', ');
    assert.equal(String(group.length), count, 'Inventory family size');
    assert.ok(
      group.every((id) => id.startsWith(family + '-')),
      'Inventory family'
    );
    ids.push(...group);
  }
  assert.deepEqual(
    ids.sort(),
    Object.keys(registry).sort(),
    'Inventory differs from built registry'
  );
}

function checkRecords(files, expected) {
  assert.deepEqual(
    [...files.keys()].sort(),
    Object.keys(expected)
      .map((id) => id + '.md')
      .sort(),
    'Record filenames'
  );
  for (const [id, rows] of Object.entries(expected)) {
    const text = files.get(id + '.md').replaceAll('\r\n', '\n');
    const lines = text.split('\n');
    assert.ok(
      lines[0].trim().startsWith('# ' + id + ' · ') &&
        lines.filter((line) => /^#\s/.test(line)).length === 1,
      'Record heading ' + id
    );
    const table = lines
      .map((line) => line.trim())
      .filter((line) => line.includes('|'));
    assert.deepEqual(
      table,
      [
        '| Authority | Default | Path | Finding |',
        '|---|---|---|---|',
        ...rows.map((row) => '| ' + row.join(' | ') + ' |'),
      ],
      'Record metadata ' + id
    );
    for (const section of ['Decision', 'Boundary', 'Policy', 'Proof']) {
      const marker = '**' + section + '.**';
      const hits = lines.filter((s) => s.startsWith(marker));
      assert.ok(
        hits.length === 1 && /[A-Za-z]/.test(hits[0].slice(marker.length)),
        'Record section ' + id + ' ' + section
      );
    }
    for (const revision of ['2025-11-25', '2026-07-28'])
      assert.ok(text.includes(revision), 'Missing revision ' + id);
    assert.ok(
      text.includes('](../../verification/traceable-rules.mjs)'),
      'Missing suite link ' + id
    );
  }
}

export function verifyRecords(pilot, registry) {
  const inventory = readFileSync(task, 'utf8');
  const files = new Map();
  let template = false;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    assert.ok(entry.isFile(), 'Unexpected record entry ' + entry.name);
    if (entry.name === 'TEMPLATE.md') {
      template = true;
      continue;
    }
    assert.match(
      entry.name,
      /^[A-Z]+-\d{3}\.md$/,
      'Unexpected record filename'
    );
    files.set(
      entry.name,
      readFileSync(new URL(entry.name, directory), 'utf8').replaceAll(
        '\r\n',
        '\n'
      )
    );
  }
  assert.ok(template, 'Missing record template');
  const expected = {};
  for (const [id, authority, severity, path, cases, keys] of pilot) {
    assert.ok(
      Object.hasOwn(registry, id) && !Object.hasOwn(expected, id),
      'Invalid pilot ID ' + id
    );
    assert.equal(new Set(keys).size, keys.length, 'Duplicate finding');
    assert.ok(keys.length && cases.length, 'Empty pilot entry ' + id);
    if (id === 'LLM-011') {
      assert.deepEqual(keys, Object.keys(messages), 'Warning metadata keys');
      const modes = new Set(
        cases.map(([, warnings]) => [...warnings].sort().join(','))
      );
      assert.deepEqual(
        modes,
        new Set(['', 'hint', 'name', 'hint,name']),
        'Missing LLM-011 combination'
      );
    }
    expected[id] = keys.map((key) => [authority, severity, path, key]);
  }
  assert.deepEqual(
    Object.keys(expected).sort(),
    ['BP-005', 'LLM-011', 'SCH-002'],
    'Pilot scope'
  );
  for (const [id, rows] of Object.entries(contracts)) {
    assert.ok(
      !Object.hasOwn(expected, id) && rows.length,
      'Invalid contract ' + id
    );
    const keys = rows.map((r) => r[3]);
    assert.equal(new Set(keys).size, keys.length, 'Duplicate finding ' + id);
    expected[id] = rows.map((row) => row.slice(0, 4));
  }
  assert.deepEqual(
    Object.keys(expected).sort(),
    Object.keys(registry).sort(),
    'Record coverage'
  );
  checkInventory(inventory, registry);
  checkRecords(files, expected);

  // Each independent corruption must fail for the intended reason.
  let rejected = 0;
  function reject(run, reason) {
    assert.throws(run, reason);
    rejected++;
  }
  const filename = 'LLM-011.md';
  const original = files.get(filename);
  const change = (before, after, reason) => {
    const altered = original.replace(before, after);
    assert.notEqual(altered, original);
    reject(
      () => checkRecords(new Map(files).set(filename, altered), expected),
      reason
    );
  };
  // Remove each file independently, even when several rules share metadata.
  for (const id of Object.keys(contracts)) {
    const partial = new Map(files);
    partial.delete(id + '.md');
    reject(() => checkRecords(partial, expected), /Record filenames/);
  }
  const mixed = 'BP-010.md';
  const renamed = files
    .get(mixed)
    .replace('| governance | error |', '| specification | error |');
  assert.notEqual(renamed, files.get(mixed));
  reject(
    () => checkRecords(new Map(files).set(mixed, renamed), expected),
    /Record metadata BP-010/
  );
  const missing = new Map(files);
  missing.delete(filename);
  reject(() => checkRecords(missing, expected), /Record filenames/);
  for (const extra of ['LLM-999.md', 'llm-011.md', 'LLM-011-copy.md']) {
    reject(
      () => checkRecords(new Map(files).set(extra, original), expected),
      /Record filenames/
    );
  }
  change('# LLM-011', '# LLM-010', /Record heading/);
  change(' | hint |', ' | name |', /Record metadata/);
  change(/^(\| heuristic .*hint \|)$/m, '$1\n$1', /Record metadata/);
  change(/^[|] heuristic .*hint [|]\n/m, '', /Record metadata/);
  change('heuristic', 'governance', /Record metadata/);
  change(' | description |', ' | annotations |', /Record metadata/);
  change('traceable-rules.mjs', 'other.mjs', /Missing suite link/);
  change('suggestion', 'warning', /Record metadata/);
  change('**Policy.**', '', /Record section/);
  change(/^\*\*Policy\.\*\*.*$/m, '**Policy.**', /Record section/);
  change('2025-11-25', '2024-01-01', /Missing revision/);
  reject(
    () => checkInventory(inventory.replace('SCH-002', 'SCH-001'), registry),
    /Inventory differs/
  );
  reject(
    () => checkInventory(inventory.replace('SCH-002', 'SCH-999'), registry),
    /Inventory differs/
  );
  const issue = (key) => ({ message: "Tool 'sample' " + messages[key] });
  const both = ['name', 'hint'];
  checkWarnings([issue('hint'), issue('name')], 'sample', both);
  for (const bad of [
    [issue('name'), issue('name')],
    [issue('hint'), issue('hint')],
    [issue('hint')],
    [issue('name'), { message: 'unrecognized' }],
  ]) {
    reject(
      () => checkWarnings(bad, 'sample', both),
      /LLM-011 warning identity/
    );
  }
  reject(
    () => checkWarnings([issue('name')], 'sample', ['hint']),
    /LLM-011 warning identity/
  );
  checkRecords(files, expected);
  console.log(rejected, 'negative controls rejected');
}
