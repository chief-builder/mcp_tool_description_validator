import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  createSnapshot,
  parseSnapshot,
  serializeSnapshot,
  snapshotFromFile,
} from '../dist/index.js';
const dir = mkdtempSync(join(tmpdir(), 'snapshot-check-'));
const target = process.argv[2];
const checks = {};
function rejects(fn) {
  try {
    fn();
    return false;
  } catch (error) {
    return /Invalid snapshot|Snapshot .*limit/.test(error.message);
  }
}
const echo = {
  name: 'echo',
  inputSchema: { type: 'object' },
  'x-lab': { revision: 1 },
};
const snap = createSnapshot(
  { tools: [echo] },
  { provenance: { kind: 'file' } }
);
const text = serializeSnapshot(snap);
const path = join(dir, 'tools.json'),
  out = join(dir, 'snapshot.json');
function cli(...args) {
  const r = spawnSync(
    process.execPath,
    ['bin/mcp-validate.js', 'snapshot', ...args, '--out', out],
    { encoding: 'utf8', timeout: 10000 }
  );
  if (r.error || r.signal) throw r.error ?? new Error(r.signal);
  return r;
}
try {
  if (!target || target === 'snapshotPrecision')
    checks.snapshotPrecision = rejects(() =>
      parseSnapshot(
        text.replace('"revision":1', '"revision":1.00000000000000001')
      )
    );
  if (!target || target === 'snapshotOptions') {
    let calls = 0;
    const input = Object.defineProperty({}, 'provenance', {
      enumerable: true,
      get() {
        calls++;
        return { kind: 'file' };
      },
    });
    checks.snapshotOptions =
      rejects(() => createSnapshot({ tools: [] }, input)) && calls === 0;
  }
  if (!target || target === 'snapshotHash')
    checks.snapshotHash = rejects(() =>
      parseSnapshot(text.replace('"revision":1', '"revision":2'))
    );
  if (!target || target === 'snapshotKeys')
    checks.snapshotKeys = rejects(() =>
      parseSnapshot(text.replace('"name":', '"na\\u006de":"other","name":'))
    );
  if (!target || target === 'snapshotSize')
    checks.snapshotSize = rejects(() => parseSnapshot(text.padEnd(8388609)));
  if (!target || target === 'snapshotDepth') {
    let tree = {};
    for (let i = 0; i < 62; i++) tree = [tree];
    checks.snapshotDepth = rejects(() => createSnapshot({ tools: [], tree }));
  }
  if (!target || target === 'snapshotCount')
    checks.snapshotCount = rejects(() =>
      createSnapshot({ tools: [], extra: Array(500000).fill(0) })
    );
  if (!target || target === 'snapshotTools')
    checks.snapshotTools = rejects(() =>
      createSnapshot({ tools: Array(10001).fill(echo) })
    );
  if (!target || target === 'snapshotSource')
    checks.snapshotSource = rejects(() =>
      createSnapshot({ tools: [{ ...echo, source: { location: 'private' } }] })
    );
  if (!target || target === 'snapshotNumber')
    checks.snapshotNumber = rejects(() =>
      createSnapshot({ tools: [], number: 2 ** 53 })
    );
  if (!target || target === 'snapshotGetter') {
    let calls = 0;
    const obj = Object.defineProperty({ tools: [] }, 'test', {
      enumerable: true,
      get() {
        calls++;
        return 1;
      },
    });
    checks.snapshotGetter = rejects(() => createSnapshot(obj)) && calls === 0;
  }
  if (!target || target === 'snapshotYaml') {
    const yaml = join(dir, 'input.yaml');
    writeFileSync(yaml, 'tools: []\ntools: []');
    checks.snapshotYaml = await snapshotFromFile(yaml).then(
      () => false,
      (e) => /Invalid snapshot/.test(e.message)
    );
  }
  writeFileSync(path, JSON.stringify(echo));
  if (!target || target === 'snapshotOverwrite') {
    writeFileSync(out, 'preserve');
    checks.snapshotOverwrite =
      cli(path).status === 2 && readFileSync(out, 'utf8') === 'preserve';
    rmSync(out, { force: true });
  }
  if (!target) {
    assert.equal(
      snap.contentHash,
      '9e9d84e39bcbdc38ba2d50101bea3e2a7b4f8c190465bf8e5b851c330ce6661b'
    );
    assert.equal(cli(path).status, 0);
    assert.equal(readFileSync(out, 'utf8'), text);
    rmSync(out);
    for (const args of [
      [],
      [path, '--server', 'private-sentinel'],
      [path, '--spec-version', 'bad'],
    ]) {
      const result = cli(...args);
      assert.equal(result.status, 2);
      assert.ok(
        !result.stderr.includes(dir) &&
          !result.stderr.includes('private-sentinel')
      );
    }
    assert.deepEqual(readdirSync(dir).sort(), ['input.yaml', 'tools.json']);
    for (const [name, ok] of Object.entries(checks)) assert.ok(ok, name);
  }
  console.log(JSON.stringify(checks));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
