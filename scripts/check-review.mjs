// Review records attest to human or agent work. Git can verify scope, not identity.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', timeout: 12000 });
const [base, head] = process.argv.slice(2);
const sha = (s) => assert.match(s, /^[a-f0-9]{40}$/);
sha(base);
sha(head);
const diff = (a, b) =>
  git('diff', '--no-renames', '--name-only', '-z', a, b)
    .split('\0')
    .filter(Boolean);
const start = git('merge-base', base, head).trim();
const files = diff(start, head);
const records = files.filter((f) =>
  /^workflow\/releases\/[^/]+\/[a-z0-9-]+\/verification\.json$/.test(f)
);
assert.equal(
  records.length,
  1,
  'Update one task verification.json for this PR'
);
const record = records[0];
const read = (path) => git('show', head + ':' + path);
const r = JSON.parse(read(record));
const text = (v, label) =>
  assert(
    typeof v === 'string' &&
      v.trim().length >= 4 &&
      !/^(pending|todo|tbd|unknown|n\/a)$/i.test(v.trim()),
    label
  );
const changed = files.filter((f) => f !== record);
if (r.kind === 'wording') {
  assert(
    changed.length && changed.every((f) => f.endsWith('.md')),
    'Only Markdown wording may be exempt'
  );
  text(r.reason, 'Explain why behavior and procedures are unchanged');
  for (const path of changed) {
    const before = git('show', start + ':' + path);
    const codeBlocks = (value) =>
      value.match(/^[ \t]*(?:```|~~~)[\s\S]*?^[ \t]*(?:```|~~~).*$/gm) ?? [];
    assert.deepEqual(
      codeBlocks(before),
      codeBlocks(read(path)),
      'Review changed code examples'
    );
  }
} else {
  assert.equal(r.kind, 'review');
  sha(r.revision);
  git('merge-base', '--is-ancestor', r.revision, head);
  git('merge-base', '--is-ancestor', start, r.revision);
  assert.deepEqual(
    diff(r.revision, head).filter((f) => f !== record),
    [],
    'Substantive changes after review require another verifier pass'
  );
  assert(changed.length > 0);
  text(r.author, 'Missing author');
  text(r.verifier, 'Missing verifier');
  assert.notEqual(
    r.author.trim().toLowerCase(),
    r.verifier.trim().toLowerCase(),
    'Self-review'
  );
  assert.equal(r.verdict, 'pass');
  text(r.method, 'Missing verifier method');
  assert(Array.isArray(r.findings));
  for (const item of r.findings) {
    text(item.finding, 'Missing finding');
    text(item.answer, 'Unanswered finding');
    assert(['resolved', 'accepted-risk'].includes(item.status));
  }
  for (const key of [
    'offline',
    'localLive',
    'externalLive',
    'cleanup',
    'approval',
    'residualRisk',
    'nextAction',
  ])
    text(r[key], 'Missing evidence or skip reason for ' + key);
  for (const key of ['protocol', 'security', 'concept'])
    assert.equal(typeof r[key], 'boolean', key);
  if (r.protocol)
    assert(
      /^passed: /i.test(r.localLive) || /^passed: /i.test(r.externalLive),
      'Protocol changes require live verification'
    );
  if (r.security) text(r.mutations, 'Missing named mutation results');
  if (r.concept || changed.some((f) => f.startsWith('docs/concepts/'))) {
    const diagrams = changed.filter((f) => /^docs\/concepts\/.+\.md$/.test(f));
    assert(
      diagrams.some((f) => /^```mermaid\r?\n[\s\S]+?^```/m.test(read(f))),
      'Add or update Mermaid under docs/concepts'
    );
  }
}
console.log('Review scope checked for ' + record);
