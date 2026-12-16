// Accept a separate installed package directory for consumer rehearsals.
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  mkdirSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
const root = resolve(process.argv[2] ?? '.');
const {
  createSnapshot,
  createReport,
  compareReports,
  validateSnapshot,
  parseReport,
} = await import(pathToFileURL(join(root, 'dist/index.js')));
const raw = JSON.parse(readFileSync(join(root, 'examples/polished-tools.json')))
  .tools[0];
raw.inputSchema.properties.url = {
  type: 'string',
  description: 'Destination address for the selected support article.',
  maxLength: 512,
};
raw['x-extra'] = 'PRIVATE-EXTENSION';
const snapshot = createSnapshot({ tools: [raw] });
const lock = { policyVersion: 1, lock: true };
const control = await validateSnapshot(snapshot, { operatorPolicy: lock });
const expiresAt = '2031-05-01T00:00:00.12Z';
const operatorPolicy = {
  ...lock,
  exceptions: [
    {
      id: 'PRIVATE-ID',
      tool: raw.name,
      rule: 'SEC-005',
      catalogDigest: control.policyDecision.catalogDigest,
      reason: 'PRIVATE-REASON',
      expiresAt,
    },
  ],
};
const now = Date.now;
let active, expired;
try {
  Date.now = () => Date.parse(expiresAt) - 1;
  active = await createReport(snapshot, { operatorPolicy });
  Date.now = () => Date.parse(expiresAt);
  expired = await createReport(snapshot, { operatorPolicy });
} finally {
  Date.now = now;
}
// Inspect the producer before passing the result through the strict reader.
// A deliberately leaked field must fail this probe even if parsing rejects it.
const reportPrivacy =
  !JSON.stringify(active).includes('PRIVATE') &&
  !JSON.stringify(active).includes(raw.name);
if (process.argv[3] === 'reportPrivacy') {
  console.log(JSON.stringify({ reportPrivacy }));
} else {
  const rejects = (data) => {
    try {
      parseReport(data);
      return false;
    } catch (e) {
      return e.message === 'Invalid report';
    }
  };
  const changed = await createReport(
    createSnapshot({ tools: [{ ...raw, 'x-extra': 2 }] }),
    { operatorPolicy: lock }
  );
  const drift = compareReports(expired, changed);
  const expiry = compareReports(active, expired);
  const duplicate = structuredClone(expired);
  duplicate.settings.rules.push(duplicate.settings.rules[0]);
  const invalidIndex = structuredClone(active);
  invalidIndex.decision.applied[0].issueIndex = invalidIndex.findings.findIndex(
    (f) => f.severity !== 'error'
  );
  const checks = {
    reportVersion: rejects({ ...expired, reportVersion: 2 }),
    reportStrict: rejects({ ...expired, reason: 'PRIVATE' }),
    reportKeys: rejects(
      JSON.stringify(expired).replace('{', '{"reportVersion":1,')
    ),
    reportRules: rejects(duplicate),
    reportSkipped: rejects({
      ...expired,
      skippedSpecificationRules: ['SCH-005'],
    }),
    reportCounts: rejects({
      ...expired,
      summary: { ...expired.summary, validTools: 1 },
    }),
    reportValid: rejects({ ...expired, valid: true }),
    reportStatus: rejects({ ...expired, specificationStatus: 'fail' }),
    reportGate: rejects({
      ...expired,
      decision: { ...expired.decision, allowed: true },
    }),
    reportReference: rejects(invalidIndex),
    reportInput:
      !drift.comparable &&
      !drift.equal &&
      drift.input.includes('catalogHash') &&
      !drift.findings.length,
    reportExpiry:
      active.decision.allowed &&
      !expired.decision.allowed &&
      expiry.comparable &&
      !expiry.equal &&
      expiry.outcomes.length === 1 &&
      expiry.outcomes[0].field === 'decision',
    reportPrivacy,
  };
  if (process.argv[3]) {
    assert.ok(Object.hasOwn(checks, process.argv[3]));
    console.log(JSON.stringify({ [process.argv[3]]: checks[process.argv[3]] }));
  } else {
    assert.ok(Object.values(checks).every(Boolean), JSON.stringify(checks));
    const schema = JSON.parse(
      readFileSync(join(root, 'schemas/report-v1.json'))
    );
    const accepts = new Ajv().compile(schema);
    assert.ok(accepts(active), JSON.stringify(accepts.errors));
    assert.ok(!accepts({ ...active, reason: 'private' }));
    assert.deepEqual(active.summary, control.summary);
    assert.equal(active.valid, false);
    const dir = mkdtempSync(join(tmpdir(), 'reports-'));
    try {
      const cmd = (expected, ...args) => {
        const result = spawnSync(
          process.execPath,
          [join(root, 'bin/mcp-validate.js'), ...args],
          { encoding: 'utf8', timeout: 8000, cwd: dir }
        );
        if (result.error || result.signal)
          throw result.error ?? new Error(result.signal);
        assert.equal(result.status, expected, result.stderr);
        if (expected === 2) {
          assert.doesNotMatch(result.stderr, /PRIVATE/);
          return;
        }
        return JSON.parse(result.stdout);
      };
      mkdirSync(join(dir, 'moved'));
      writeFileSync(join(dir, 'mcp-validate.config.json'), '{"invalid":true}');
      writeFileSync(join(dir, 's.json'), JSON.stringify(snapshot));
      const before = cmd(1, '--snapshot', 's.json', '--report', '--ci');
      assert.deepEqual(before, await createReport(snapshot));
      const after = cmd(
        0,
        '--snapshot',
        's.json',
        '--report',
        '--ci',
        '--rule',
        'SEC-005=warning'
      );
      assert.equal(after.valid, true);
      for (const [file, data] of [
        ['a', before],
        ['b', after],
        ['moved/a', before],
        ['PRIVATE', { ...before, reportVersion: 99 }],
      ])
        writeFileSync(join(dir, file), JSON.stringify(data, null, 2));
      assert.ok(cmd(0, 'compare', 'a', 'moved/a').equal);
      const diff = cmd(0, 'compare', 'a', 'b');
      assert.deepEqual(diff, compareReports(before, after));
      assert.equal(diff.comparable, false);
      assert.equal(diff.settingsDiff[0].field, 'rules.SEC-005');
      assert.equal(diff.findings.length, 1);
      assert.equal(diff.findings[0].before.severity, 'error');
      assert.equal(diff.findings[0].after.severity, 'warning');
      cmd(2, 'compare', 'PRIVATE', 'a');
      cmd(2, 'compare', 'a');
      cmd(2, '--ci', 'compare', 'a', 'b');
      cmd(2, '--snapshot', 's.json', '--format', 'json', '--report');
      cmd(2, '--report', 's.json');
      console.log(
        'Portable reports, schema, relocated comparison, rule change, privacy, expiry and guard probes passed'
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
