import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'lock-'));
try {
  const cli = (...args) => {
    const r = spawnSync(
      process.execPath,
      [resolve('bin/mcp-validate.js'), ...args],
      { cwd: dir, encoding: 'utf8', timeout: 8000 }
    );
    if (r.error || r.signal) throw r.error ?? new Error(r.signal);
    return r;
  };
  const file = resolve('examples/polished-tools.json');
  const config = join(dir, 'mcp-validate.config.json');
  const policy = join(dir, 'operator.json');
  writeFileSync(config, JSON.stringify({ profile: 'compliance' }));
  writeFileSync(policy, JSON.stringify({ lock: true, policyVersion: 1 }));
  const report = (...args) => {
    const r = cli(file, '--format', 'json', ...args);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.equal(report().metadata.validationProfile, 'compliance');
  assert.equal(
    report('--policy', policy, '--rule', 'SEC-005=on').metadata
      .validationProfile,
    'governance'
  );
  for (const args of [
    ['--config', config, '--profile', 'governance'],
    ['--profile', 'compliance'],
    ['--profile', 'compliance', '--profile', 'governance'],
    ['--rule', 'SEC-005=off', '--rule', 'SEC-005=on'],
    ['--policy', policy],
    ['--rule', 'SEC-005=off'],
    ['--spec-version', '2025-11-25'],
    ['--discovery-spec-version', '2025-11-25'],
  ]) {
    const r = cli(file, '--policy', policy, ...args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Policy conflict/);
    assert.equal(r.stdout, '');
    assert.ok(!r.stderr.includes(dir));
  }
  for (const invalid of [
    '{',
    'null',
    '{"lock":false,"policyVersion":1}',
    '{"lock":true,"policyVersion":1,"llm":"SECRET"}',
  ]) {
    writeFileSync(policy, invalid);
    for (const args of [
      [file, '--policy', policy],
      ['serve', '--port', '0', '--policy', policy],
      ['--policy', policy, 'serve', '--port', '0'],
    ]) {
      const r = cli(...args);
      assert.equal(r.status, 2);
      assert.match(r.stderr, /operator policy/i);
      assert.ok(!r.stderr.includes(dir) && !r.stderr.includes('SECRET'));
    }
  }
  console.log(
    'Operator lock CLI, ambient discovery, conflicts and startup controls passed'
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
