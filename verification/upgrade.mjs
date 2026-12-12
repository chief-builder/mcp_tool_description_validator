// Provide directories containing a built checkout and its single npm pack tarball.
// Run in an isolated temporary consumer. Only lockfile-pinned dependencies are installed.
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  copyFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const work = mkdtempSync(join(tmpdir(), 'validator-upgrade-'));
const name = 'mcp-tool-description-validator';
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const outputs = [];
try {
  for (const [i, dir] of process.argv.slice(2).entries()) {
    const source = resolve(dir);
    const lock = json(join(source, 'package-lock.json'));
    const meta = json(join(source, 'package.json'));
    assert.equal(meta.name, name);
    const archives = readdirSync(source).filter(
      (x) => x.startsWith(name + '-') && x.endsWith('.tgz')
    );
    assert.equal(archives.length, 1);
    const tar = 'package-' + i + '.tgz';
    copyFileSync(join(source, archives[0]), join(work, tar));
    const resolved = 'file:' + tar;
    const integrity =
      'sha512-' +
      createHash('sha512')
        .update(readFileSync(join(work, tar)))
        .digest('base64');
    const consumer = {
      name: 'upgrade-consumer',
      private: true,
      type: 'module',
      dependencies: { [name]: resolved },
    };
    assert.equal(lock.version, meta.version);
    assert.equal(lock.packages[''].version, meta.version);
    lock.name = consumer.name;
    lock.packages[''] = consumer;
    const {
      version,
      dependencies,
      peerDependencies,
      peerDependenciesMeta,
      bin,
      engines,
    } = meta;
    lock.packages['node_modules/' + name] = {
      version,
      dependencies,
      peerDependencies,
      peerDependenciesMeta,
      bin,
      engines,
      resolved,
      integrity,
    };
    writeFileSync(join(work, 'package.json'), JSON.stringify(consumer));
    writeFileSync(join(work, 'package-lock.json'), JSON.stringify(lock));
    const run = (cmd, args) =>
      execFileSync(cmd, args, { cwd: work, encoding: 'utf8', timeout: 120000 });
    run('npm', [
      i ? 'install' : 'ci',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--omit=dev',
    ]);
    const installed = join(work, 'node_modules', name);
    for (const file of ['dist/index.js', 'dist/index.d.ts', 'dist/cli.js']) {
      assert.deepEqual(
        readFileSync(join(installed, file)),
        readFileSync(join(source, file))
      );
    }
    if (!i)
      copyFileSync(
        join(installed, 'examples/polished-tools.json'),
        join(work, 'tools.json')
      );
    const entry = join(installed, 'bin/mcp-validate.js');
    assert.equal(json(join(installed, 'package.json')).version, version);
    assert.equal(run(process.execPath, [entry, '--version']).trim(), version);
    const cli = JSON.parse(
      run(process.execPath, [
        join(installed, 'bin/mcp-validate.js'),
        'tools.json',
        '--ci',
        '--format',
        'json',
      ])
    );
    const result = JSON.parse(
      run(process.execPath, [
        '--input-type=module',
        '-e',
        `
    import {validateFile,validate,createApp} from 'mcp-tool-description-validator'
    import {readFileSync} from 'node:fs'
    const tools=JSON.parse(readFileSync('tools.json','utf8')).tools
    const r=await validateFile('tools.json',{discoverConfig:false})
    const e=await validate([],{discoverConfig:false})
    const app=createApp({logger:()=>{}})
    const health=await (await app.request('/health')).json()
    const api=await app.request('/validate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tools})})
    const h=await api.json()
    console.log(JSON.stringify({versions:[health.version,r.metadata.validatorVersion,h.metadata.validatorVersion],valid:r.valid,count:r.summary.totalTools,score:r.summary.maturityScore,http:api.status,apiValid:h.valid,empty:[e.compliant,e.summary.maturityScore,e.specificationStatus]}))
    `,
      ])
    );
    assert.equal(cli.metadata.validatorVersion, version);
    assert.deepEqual(result.versions, [version, version, version]);
    assert.equal(cli.valid, true);
    assert.equal(result.valid, true);
    assert.equal(result.apiValid, true);
    assert.equal(result.http, 200);
    assert.equal(result.count, 2);
    assert.equal(cli.summary.maturityScore, result.score);
    outputs.push(result);
  }
  assert.equal(outputs.length, 2);
  const [before, after] = outputs;
  assert.deepEqual(before.empty, [true, 100, null]);
  assert.deepEqual(after.empty, [false, null, 'incomplete']);
  assert.deepEqual(
    { ...before, versions: after.versions, empty: after.empty },
    after
  );
  console.log(JSON.stringify(outputs, null, 2));
} finally {
  rmSync(work, { recursive: true, force: true });
}
