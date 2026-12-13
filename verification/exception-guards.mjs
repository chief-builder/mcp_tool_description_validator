// Synthetic catalog shared by built API, service and CLI probes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createApp,
  validate,
  formatSarifOutput,
  formatHumanOutput,
} from '../dist/index.js';
const raw = JSON.parse(readFileSync('examples/polished-tools.json')).tools[0];
raw.inputSchema.properties.url = {
  type: 'string',
  description: 'Destination address for the selected support article.',
  maxLength: 512,
};
const tool = { ...raw, source: { type: 'file', location: 'fixture', raw } };
const lock = { policyVersion: 1, lock: true };
const run = (tools, exceptions = []) =>
  validate(tools, { operatorPolicy: { ...lock, exceptions } });
const base = await run([tool]);
const entry = {
  id: 'test-01',
  tool: tool.name,
  rule: 'SEC-005',
  catalogDigest: base.policyDecision.catalogDigest,
  expiresAt: '2099-01-01T00:00:00Z',
  reason: 'NONPUBLIC-REASON',
};
const checks = {};
async function rejectsCatalog(tools) {
  try {
    await run(tools, [entry]);
    return false;
  } catch (e) {
    return /Invalid catalog/.test(e.message);
  }
}
checks.exceptionAccessor = await rejectsCatalog([
  Object.defineProperty({ ...tool }, 'source', { get: () => tool.source }),
]);
checks.exceptionElement = await rejectsCatalog(
  Object.defineProperty([tool], 0, { get: () => tool })
);
const accepted = await run([tool], [entry]);
checks.exceptionScore =
  accepted.summary.maturityScore === 91 &&
  accepted.summary.issuesBySeverity.error === 1 &&
  !accepted.valid;
checks.exceptionRedact = !JSON.stringify(accepted).includes(entry.reason);
checks.exceptionDigest = !(await run([{ ...tool, title: 'Changed' }], [entry]))
  .policyDecision.allowed;
const duplicate = [tool, tool];
const dupDigest = (await run(duplicate)).policyDecision.catalogDigest;
checks.exceptionUnique =
  (await run(duplicate, [{ ...entry, catalogDigest: dupDigest }]))
    .policyDecision.applied.length === 0;
const now = Date.now;
try {
  Date.now = () => Date.parse(entry.expiresAt);
  checks.exceptionExpiry = !(await run([tool], [entry])).policyDecision.allowed;
} finally {
  Date.now = now;
}
const mixed = [{ ...tool, icons: [{}, { src: 'http://example.invalid' }] }];
const mixedDigest = (await run(mixed)).policyDecision.catalogDigest;
const mixedResult = await run(mixed, [
  { ...entry, rule: 'BP-010', catalogDigest: mixedDigest },
]);
checks.exceptionSpec =
  mixedResult.policyDecision.applied.length === 1 &&
  mixedResult.specificationStatus === 'fail';
const dist = new URL('../dist/', import.meta.url);
const chunk = readdirSync(dist).find(
  (name) => name.startsWith('chunk-') && name.endsWith('.js')
);
const { RULES } = await import(new URL(chunk, dist));
const rule = RULES[entry.rule];
const original = rule.check;
try {
  rule.check = () => {
    throw new Error('synthetic');
  };
  checks.exceptionCrash = !(await run([tool], [entry])).policyDecision.allowed;
  rule.check = (...args) =>
    original
      .call(rule, ...args)
      .map((issue) => ({ ...issue, incomplete: true }));
  const incomplete = await run([tool], [entry]);
  assert.equal(
    incomplete.issues.find((i) => i.id === entry.rule)?.incomplete,
    true
  );
  checks.exceptionIncomplete = !incomplete.policyDecision.allowed;
} finally {
  rule.check = original;
}
const dir = mkdtempSync(join(tmpdir(), 'exception-'));
try {
  const file = join(dir, 'tools.json'),
    policy = join(dir, 'operator.json');
  writeFileSync(file, JSON.stringify([raw]));
  const cli = (exceptions) => {
    writeFileSync(policy, JSON.stringify({ ...lock, exceptions }));
    const result = spawnSync(
      process.execPath,
      [
        'bin/mcp-validate.js',
        file,
        '--policy',
        policy,
        '--ci',
        '--format',
        'json',
      ],
      { encoding: 'utf8', timeout: 8000 }
    );
    if (result.error || result.signal || result.status === 2)
      throw result.error ?? new Error(result.stderr);
    return result;
  };
  const allowed = cli([entry]);
  checks.exceptionCI = allowed.status === 0 && cli([]).status === 1;
  if (!process.argv.includes('--probe')) {
    assert.deepEqual(
      JSON.parse(allowed.stdout).policyDecision,
      accepted.policyDecision
    );
    assert.equal(
      cli([{ ...entry, expiresAt: '2000-01-01T00:00:00Z' }]).status,
      1
    );
    const app = createApp({
      operatorPolicy: { ...lock, exceptions: [entry] },
      logger: () => {},
    });
    const response = await app.request('/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: [raw] }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.policyDecision, accepted.policyDecision);
    assert.ok(!JSON.stringify(result).includes(entry.reason));
    const sarif = JSON.parse(formatSarifOutput(result));
    assert.equal(sarif.runs[0].results[0].level, 'error');
    assert.equal(sarif.runs[0].results[0].properties.exception.id, entry.id);
    for (const quiet of [false, true])
      assert.match(
        formatHumanOutput(result, { quiet }),
        /Locked policy: ALLOW/
      );
    assert.equal(result.valid, false);
    assert.equal(result.policyDecision.allowed, true);
    assert.deepEqual(accepted.issues, base.issues);
    assert.deepEqual(accepted.summary, base.summary);
    for (const [key, value] of Object.entries(checks)) assert.ok(value, key);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify(checks));
