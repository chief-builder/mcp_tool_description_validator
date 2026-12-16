import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = resolve(process.argv[2] ?? '.');
const {
  createApp,
  createSnapshot,
  serializeSnapshot,
  validateSnapshot,
  validateFile,
} = await import(pathToFileURL(join(root, 'dist/index.js')));
const good = JSON.parse(
  readFileSync(join(root, 'examples/polished-tools.json'))
).tools[0];
const dir = mkdtempSync(join(tmpdir(), 'offline-'));
const path = join(dir, 'private-snapshot.json');
const appFor = (operatorPolicy) =>
  createApp({ logger: () => {}, operatorPolicy });
const post = (app, body) =>
  app.request('/validate-snapshot', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
function cli(...args) {
  const result = spawnSync(
    process.execPath,
    [join(root, 'bin/mcp-validate.js'), '--snapshot', path, '--ci', ...args],
    { cwd: dir, encoding: 'utf8', timeout: 8000 }
  );
  if (result.error || result.signal)
    throw result.error ?? new Error(result.signal);
  return result;
}
const stable = (result) =>
  JSON.parse(
    JSON.stringify({
      ...result,
      metadata: {
        ...result.metadata,
        timestamp: undefined,
        duration: undefined,
      },
    })
  );
const findings = ({
  valid,
  compliant,
  specificationStatus,
  skippedSpecificationRules,
  summary,
  issues,
  tools,
}) =>
  JSON.parse(
    JSON.stringify({
      valid,
      compliant,
      specificationStatus,
      skippedSpecificationRules,
      summary,
      issues,
      tools: tools.map(({ name, valid, issues }) => ({ name, valid, issues })),
    })
  );
try {
  writeFileSync(join(dir, 'mcp-validate.config.json'), '{"invalid":true}');
  const app = appFor();
  const legacy = '2025-11-25',
    modern = '2026-07-28';
  let count = 0;
  for (const specVersion of [legacy, modern])
    for (const profile of ['governance', 'compliance'])
      for (const tools of [
        [good],
        [{ ...good, inputSchema: { type: 'string' } }],
        [],
        [good, good],
      ]) {
        const snapshot = createSnapshot({ tools }, { specVersion });
        const text = serializeSnapshot(snapshot);
        const file = join(dir, 'original.json');
        writeFileSync(file, JSON.stringify({ tools }));
        const control = await validateFile(file, {
          config: { specVersion, profile },
          discoverConfig: false,
        });
        rmSync(file);
        writeFileSync(path, text);
        const lib = await validateSnapshot(text, { config: { profile } });
        assert.deepEqual(findings(lib), findings(control));
        assert.equal(lib.metadata.mcpSpecVersion, specVersion);
        assert.equal(lib.metadata.validationProfile, profile);
        const res = await post(app, { snapshot, config: { profile } });
        assert.equal(res.status, 200);
        assert.deepEqual(stable(await res.json()), stable(lib));
        const command = cli('--format', 'json', '--profile', profile);
        assert.equal(command.status, control.valid ? 0 : 1, command.stderr);
        assert.ok(!command.stdout.includes(dir));
        assert.deepEqual(stable(JSON.parse(command.stdout)), stable(lib));
        count++;
      }
  assert.equal(count, 16);
  const raw = structuredClone(good);
  raw.inputSchema.properties.url = {
    type: 'string',
    description: 'Destination address for the selected support article.',
    maxLength: 512,
  };
  const snapshot = createSnapshot({ tools: [raw] });
  writeFileSync(path, serializeSnapshot(snapshot));
  const lock = { policyVersion: 1, lock: true };
  const base = await validateSnapshot(snapshot, { operatorPolicy: lock });
  for (const allowed of [true, false]) {
    const operatorPolicy = {
      ...lock,
      exceptions: [
        {
          id: 'offline',
          tool: raw.name,
          rule: 'SEC-005',
          catalogDigest: base.policyDecision.catalogDigest,
          expiresAt: allowed ? '2099-01-01T00:00:00Z' : '2000-01-01T00:00:00Z',
          reason: 'NONPUBLIC-REASON',
        },
      ],
    };
    writeFileSync(join(dir, 'lock.json'), JSON.stringify(operatorPolicy));
    const command = cli('--policy', 'lock.json', '--format', 'json');
    assert.equal(command.status, allowed ? 0 : 1, command.stderr);
    const res = await post(appFor(operatorPolicy), { snapshot });
    assert.equal(res.status, 200);
    for (const result of [
      await validateSnapshot(snapshot, { operatorPolicy }),
      await res.json(),
      JSON.parse(command.stdout),
    ]) {
      assert.equal(result.policyDecision.allowed, allowed);
      assert.equal(result.valid, false);
      assert.equal(result.summary.maturityScore, 91);
      assert.equal(result.summary.issuesBySeverity.error, 1);
      assert.doesNotMatch(
        JSON.stringify(result),
        /NONPUBLIC-REASON|private-snapshot/
      );
    }
  }
  writeFileSync(join(dir, 'wrong.yaml'), 'specVersion: ' + legacy + '\n');
  writeFileSync(join(dir, 'right.yaml'), 'specVersion: ' + modern + '\n');
  assert.equal(
    JSON.parse(cli('--config', 'right.yaml', '--format', 'sarif').stdout)
      .version,
    '2.1.0'
  );
  for (const args of [
    ['--config', 'wrong.yaml', '--spec-version', modern],
    ['--llm'],
    ['--profile', 'private-invalid'],
    ['--spec-version', 'private-unsupported'],
    ['--server', 'private-command'],
    ['--snapshot', path],
    ['--policy', 'lock.json', '--profile', 'compliance'],
    ['original.json'],
    ['--discovery-spec-version', modern],
  ]) {
    const r = cli(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.doesNotMatch(r.stderr + r.stdout, /private-|NONPUBLIC/);
  }
  for (const invalid of [
    { snapshot, config: { specVersion: legacy } },
    { snapshot: { ...snapshot, catalog: { tools: [] } } },
    { snapshot: { ...snapshot, snapshotVersion: 2 } },
  ]) {
    writeFileSync(path, JSON.stringify(invalid.snapshot));
    assert.equal(
      cli(...(invalid.config ? ['--spec-version', legacy] : [])).status,
      2
    );
    await assert.rejects(
      validateSnapshot(invalid.snapshot, { config: invalid.config }),
      /snapshot/i
    );
    assert.equal((await post(app, invalid)).status, 400);
  }
  console.log(
    '16 offline comparisons, active and expired locks, invalid imports and CLI options passed'
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
