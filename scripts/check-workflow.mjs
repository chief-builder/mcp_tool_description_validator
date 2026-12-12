import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { strict as assert } from 'node:assert';

const read = (file) => readFileSync(file, 'utf8');
const principle = read('README.md')
  .split('\n')
  .find((line) => line.startsWith('> Every product capability'));
assert(
  principle?.endsWith('Every published claim has evidence.'),
  'Missing guiding principle'
);
for (const file of ['workflow/PROJECT.md', 'AGENTS.md', 'CLAUDE.md'])
  assert(read(file).includes(principle), file + ' differs from README');
function localFile(path) {
  assert(
    resolve(path).startsWith(process.cwd() + sep),
    'External path ' + path
  );
  assert(statSync(path).isFile(), 'Missing file ' + path);
}
const files = readdirSync('workflow', { recursive: true })
  .filter((f) => f.endsWith('.md'))
  .map((f) => join('workflow', f));
for (const file of [
  ...files,
  'AGENTS.md',
  'CLAUDE.md',
  'CONTRIBUTING.md',
  'README.md',
]) {
  for (const [, target] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|#)/i.test(target)) continue;
    const path = join(dirname(file), decodeURIComponent(target.split('#')[0]));
    assert(
      statSync(path).isFile() || statSync(path).isDirectory(),
      file + ' link ' + path
    );
  }
}
const capabilities = new Set(
  [...read('workflow/PRODUCT.md').matchAll(/^\| ([A-Z]+) \|/gm)].map(
    (m) => m[1]
  )
);
const ids = new Set();
const rows = JSON.parse(read('workflow/requirements.json'));
for (const row of rows) {
  assert(
    /^[A-Z]+-\d+$/.test(row.id) && !ids.has(row.id),
    'Invalid or duplicate requirement ' + row.id
  );
  ids.add(row.id);
  assert(
    capabilities.has(row.id.split('-')[0]),
    'Unknown capability ' + row.id
  );
  for (const field of ['expected', 'method', 'reference'])
    assert(
      typeof row[field] === 'string' && row[field].trim(),
      row.id + ' missing ' + field
    );
  assert(
    ['candidate', 'planned', 'released'].includes(row.status),
    'Invalid status ' + row.id
  );
  localFile(row.reference);
}
for (const id of ['SPEC', 'POLICY', 'EVAL'])
  assert(
    rows.some((r) => r.id.startsWith(id + '-')),
    'Unmapped capability ' + id
  );
console.log(
  ids.size +
    ' requirement records and ' +
    files.length +
    ' workflow documents checked'
);
