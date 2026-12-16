import { expect, it } from 'vitest';
import {
  createReport,
  compareReports,
  createSnapshot,
  parseReport,
  validateSnapshot,
} from '../../src/index.js';
const raw = {
  name: 'PRIVATE',
  description: 'PRIVATE',
  inputSchema: { type: 'string' },
  'x-extra': 'PRIVATE',
};
const snapshot = createSnapshot({ tools: [raw, raw] });
it('projects a stable, private observation and retains duplicate positions', async () => {
  const r = await createReport(snapshot);
  expect(r.summary).toEqual((await validateSnapshot(snapshot)).summary);
  expect(r.input.contentHash).toEqual(snapshot.contentHash);
  expect(JSON.stringify(r)).not.toContain('PRIVATE');
  expect(new Set(r.findings.map((f) => f.toolIndex))).toEqual(new Set([0, 1]));
  expect(
    compareReports(r, JSON.stringify(await createReport(snapshot))).equal
  ).toBe(true);
});
it('separates input drift from settings and measured changes', async () => {
  const r = await createReport(snapshot);
  const other = await createReport(
    createSnapshot({ tools: [raw, { ...raw, 'x-extra': 1 }] })
  );
  expect(compareReports(r, other)).toMatchObject({
    equal: false,
    comparable: false,
    input: ['contentHash', 'catalogHash'],
    findings: [],
  });
  const changed = await createReport(snapshot, {
    config: { rules: { 'SCH-005': 'warning' } },
  });
  const diff = compareReports(r, changed);
  expect(diff.settings).toContain('rules');
  expect(diff.findings.length).toBeGreaterThan(0);
});
it('refuses untrusted reports with bad versions, duplicate keys or totals', async () => {
  const r = await createReport(snapshot);
  for (const input of [
    { ...r, reportVersion: 2 },
    { ...r, valid: !r.valid },
    { ...r, findings: [] },
    JSON.stringify(r).replace('{', '{"reportVersion":1,'),
  ])
    expect(() => parseReport(input)).toThrow(/Invalid report/);
});
it('preserves multiplicity and detects a finding moving between duplicate positions', async () => {
  const r = await createReport(snapshot);
  const moved = structuredClone(r);
  const issue = moved.findings.find((f) => f.toolIndex === 0)!;
  issue.fingerprint = 'a'.repeat(64);
  const swapped = structuredClone(moved);
  const other = swapped.findings.find(
    (f) => f.toolIndex === 1 && f.rule === issue.rule
  )!;
  swapped.findings[0].fingerprint = other.fingerprint;
  other.fingerprint = issue.fingerprint;
  expect(compareReports(moved, swapped).findings).toHaveLength(4);
  const repeated = structuredClone(r);
  repeated.findings[0].fingerprint = repeated.findings[1].fingerprint;
  repeated.findings[0].rule = repeated.findings[1].rule;
  expect(
    compareReports(repeated, r).findings.some((f) => f.key.endsWith('/1'))
  ).toBe(true);
});
it('keeps coverage and effective locked settings distinct from output options', async () => {
  const legacy = createSnapshot({ tools: [] }, { specVersion: '2025-11-25' });
  const a = await createReport(legacy, {
    config: { output: { verbose: true } },
  });
  expect(a.summary.maturityScore).toBeNull();
  expect(compareReports(a, await createReport(legacy)).equal).toBe(true);
  const b = await createReport(legacy, {
    operatorPolicy: {
      policyVersion: 1,
      lock: true,
      specVersion: legacy.specVersion,
      rules: { 'SCH-005': false },
    },
  });
  expect(b.skippedSpecificationRules).toContain('SCH-005');
  expect(b.specificationStatus).toBe('incomplete');
  expect(compareReports(a, b).settingsDiff).toMatchObject([
    { field: 'rules.SCH-005', after: { setting: false } },
  ]);
});
it('does not execute accessors or accept extra fields, bad indexes, or invalid counters', async () => {
  const r = await createReport(snapshot);
  let read = false;
  const accessor = Object.defineProperty({ ...r }, 'valid', {
    get() {
      read = true;
      return false;
    },
  });
  for (const input of [
    accessor,
    { ...r, reason: 'hidden' },
    {
      ...r,
      findings: [{ ...r.findings[0], toolIndex: 2 }, ...r.findings.slice(1)],
    },
    { ...r, summary: { ...r.summary, validTools: 2 } },
    { ...r, specificationStatus: 'pass' },
    { ...r, decision: { allowed: true, blockingErrors: 0, applied: [] } },
  ])
    expect(() => parseReport(input)).toThrow(/Invalid report/);
  expect(read).toBe(false);
});
it('separates provenance, revision, validator version and profile from the catalog hash', async () => {
  const base = await createReport(snapshot);
  const discovery = await createReport(
    createSnapshot(snapshot.catalog, {
      provenance: { kind: 'discovery', discoverySpecVersion: '2025-11-25' },
    })
  );
  expect(compareReports(base, discovery).input).toEqual([
    'contentHash',
    'provenance',
  ]);
  const legacy = await createReport(
    createSnapshot(snapshot.catalog, { specVersion: '2025-11-25' })
  );
  expect(compareReports(base, legacy).settings).toContain('specVersion');
  const version = structuredClone(base);
  version.settings.validatorVersion = '0.1.0';
  expect(compareReports(base, version)).toMatchObject({
    comparable: false,
    settings: ['validatorVersion'],
    findings: [],
  });
  expect(
    compareReports(
      base,
      await createReport(snapshot, { config: { profile: 'compliance' } })
    ).settings
  ).toEqual(['profile']);
});
