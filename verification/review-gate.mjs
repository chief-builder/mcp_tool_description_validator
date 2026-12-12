// Exercise the PR evidence check against real, disposable Git history.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
const cwd = mkdtempSync(join(tmpdir(), 'review-gate-'));
const options = { cwd, encoding: 'utf8', timeout: 10000 };
const git = (...args) => execFileSync('git', args, options).trim();
const put = (path, value) => {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), value);
};
function commit() {
  git('add', '.');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'fixture'
  );
  return git('rev-parse', 'HEAD');
}
const script = resolve('scripts/check-review.mjs');
try {
  git('init', '-q');
  put('README.md', 'Intro\n```sh\ntrue\n```\n');
  const base = commit();
  function check(head, reason) {
    const result = spawnSync(process.execPath, [script, base, head], options);
    assert.equal(result.status, reason ? 1 : 0, result.stderr);
    if (reason) assert.match(result.stderr, reason);
  }
  const record = 'workflow/releases/0.3.0/fixture/verification.json';
  const save = (r) => {
    put(record, JSON.stringify(r));
    return commit();
  };
  put('README.md', 'New intro\n```sh\ntrue\n```\n');
  const wording = { kind: 'wording', reason: 'Spelling only' };
  check(save(wording));
  put('README.md', 'New intro\n```sh\nfalse\n```\n');
  check(commit(), /changed code examples/);
  put('test.js', '1');
  const revision = commit();
  check(revision, /Only Markdown/);
  const ok = {
    kind: 'review',
    author: 'builder',
    verifier: 'reviewer',
    revision,
    method: 'Local fixture inspection',
    findings: [],
    verdict: 'pass',
    offline: 'passed',
    localLive: 'skipped only for this fixture',
    externalLive: 'skipped only for this fixture',
    cleanup: 'verified',
    approval: 'routine test',
    residualRisk: 'fixture only',
    nextAction: 'remove fixture',
    concept: false,
    security: false,
    protocol: false,
  };
  check(save(ok));
  check(save({ ...ok, verifier: ok.author }), /Self-review/);
  check(save({ ...ok, security: true }), /mutation results/);
  check(save({ ...ok, protocol: true }), /live verification/);
  check(save({ ...ok, concept: true }), /Mermaid/);
  check(save({ ...ok, findings: [{ finding: 'unresolved' }] }), /Unanswered/);
  put('test.js', '2');
  check(save(ok), /after review/);
  console.log('Review controls and rejection tests passed');
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
