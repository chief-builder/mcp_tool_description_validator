// Optional argument: a built pre-change checkout or installed package.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'policy-version-'));
const file = join(dir, 'tools.json');
const configPath = join(dir, 'config.json');
const one = { policyVersion: 1 };
const post = (app, tools, config) =>
  app.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tools, config }),
  });
function stable(report) {
  for (const key of ['duration', 'timestamp', 'configUsed'])
    delete report.metadata[key];
  return JSON.parse(JSON.stringify(report));
}
async function client(root) {
  const api = await import(pathToFileURL(join(root, 'dist/index.js')).href);
  const version = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8')
  ).version;
  const app = api.createApp({ logger: () => {} });
  function cli(...args) {
    const r = spawnSync(
      process.execPath,
      [join(root, 'bin/mcp-validate.js'), ...args],
      { cwd: dir, encoding: 'utf8', timeout: 10000 }
    );
    if (r.error || r.signal) throw r.error ?? new Error(r.signal);
    return r;
  }
  async function run(tools, config) {
    writeFileSync(configPath, JSON.stringify(config));
    const result = await api.validateFile(file, {
      config,
      discoverConfig: false,
    });
    const response = await post(app, tools, config);
    assert.equal(response.status, 200);
    const out = cli(file, '--config', configPath, '--format', 'json');
    assert.ok([0, 1].includes(out.status), out.stderr);
    const http = await response.json();
    const command = JSON.parse(out.stdout);
    for (const report of [result, http, command]) {
      assert.equal(report.metadata.validatorVersion, version);
      delete report.metadata.validatorVersion;
    }
    return [stable(result), stable(http), out.status, stable(command)];
  }
  return { api, app, cli, run };
}
try {
  const current = await client(fileURLToPath(new URL('../', import.meta.url)));
  const baseline = process.argv[2]
    ? await client(resolve(process.argv[2]))
    : null;
  const { api, app, cli } = current;
  const good = JSON.parse(
    readFileSync(new URL('../examples/polished-tools.json', import.meta.url))
  ).tools;
  const invalid = [{ ...good[0], inputSchema: { type: 'string' } }];
  let pairs = 0;
  for (const profile of ['governance', 'compliance']) {
    for (const specVersion of ['2025-11-25', '2026-07-28']) {
      for (const [tools, rules] of [
        [good, {}],
        [invalid, {}],
        [good, { 'SCH-002': false }],
        [[], {}],
      ]) {
        writeFileSync(file, JSON.stringify({ tools }));
        const config = { profile, specVersion, rules };
        const legacy = await current.run(tools, config);
        if (baseline)
          assert.deepEqual(legacy, await baseline.run(tools, config));
        assert.deepEqual(
          await current.run(tools, { ...config, ...one }),
          legacy
        );
        for (const report of [legacy[0], legacy[1], legacy[3]]) {
          assert.equal(report.metadata.validationProfile, profile);
          assert.equal(report.metadata.mcpSpecVersion, specVersion);
          assert.equal(
            report.specificationStatus,
            tools === invalid
              ? 'fail'
              : !tools.length || rules['SCH-002'] === false
                ? 'incomplete'
                : 'pass'
          );
        }
        pairs++;
      }
    }
  }
  for (const name of [
    'mcp-validate.config.json',
    'mcp-validate.config.yaml',
    '.mcp-validaterc',
    'package.json',
  ]) {
    const path = join(dir, name);
    writeFileSync(
      path,
      name === 'package.json'
        ? JSON.stringify({ 'mcp-validate': one })
        : name.endsWith('.json')
          ? JSON.stringify(one)
          : 'policyVersion: 1\n'
    );
    assert.equal((await api.loadConfig(path)).config.policyVersion, 1);
    const discovered = cli(file, '--format', 'json');
    assert.ok([0, 1].includes(discovered.status), discovered.stderr);
    assert.ok(JSON.parse(discovered.stdout).metadata.configUsed.endsWith(name));
    rmSync(path);
  }
  const sentinel = 'private-invalid-marker';
  for (const policyVersion of [2, '1', null, sentinel]) {
    const config = { policyVersion };
    writeFileSync(configPath, JSON.stringify(config));
    for (const args of [[file], ['serve', '--port', '0']]) {
      const out = cli(...args, '--config', configPath);
      assert.equal(out.status, 2);
      assert.equal(out.stdout, '');
      assert.match(out.stderr, /policyVersion.*1/);
      assert.ok(!out.stderr.includes(sentinel));
    }
    const res = await post(app, [], config);
    assert.equal(res.status, 400);
    const error = await res.json();
    assert.equal(error.error, 'Invalid request configuration');
    assert.match(error.message, /HTTP request.*policyVersion.*1/s);
    assert.ok(!error.message.includes(sentinel));
  }
  for (const base of [{}, one]) {
    const host = api.createApp({
      config: {
        ...api.getDefaultConfig(),
        ...base,
        profile: 'compliance',
        rules: { 'SCH-002': false },
      },
      logger: () => {},
    });
    for (const extra of [
      { llm: null },
      { lock: true },
      { exceptions: [] },
      { policyVersion: 2 },
    ]) {
      assert.equal((await post(host, good, { ...one, ...extra })).status, 400);
    }
    for (const marker of [{}, one]) {
      const res = await post(host, good, {
        ...marker,
        profile: 'governance',
        rules: { 'BP-005': false },
      });
      assert.equal(res.status, 200);
      const report = await res.json();
      assert.equal(report.metadata.validationProfile, 'governance');
      assert.ok(report.skippedSpecificationRules.includes('SCH-002'));
    }
  }
  console.log(
    pairs +
      ' paired policy cases across library, CLI and HTTP' +
      (baseline ? ' with pre-change baseline' : '')
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
