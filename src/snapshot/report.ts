import { createHash } from 'node:crypto';
import { isDeepStrictEqual as same } from 'node:util';
import {
  aggregateResults,
  checksSpecification,
  executionFailed,
} from '../core/rule-engine.js';
import { loadRules } from '../core/rule-loader.js';
import { checkBytes, copyJson, parseJson } from './data.js';
import type { CatalogSnapshot } from './index.js';
import { prepareSnapshot, type ValidateSnapshotOptions } from './validate.js';
import { reportSchema, type PortableReport } from './report-schema.js';

type Finding = PortableReport['findings'][number];
const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
function requireReport(condition: boolean) {
  if (!condition) throw new Error('Invalid report');
}

// Check references and accounting independently of the host's current rule registry.
// A historical decision is an observation only. Never apply it as a waiver.
function checkConsistency(r: PortableReport) {
  const rules = new Map(r.settings.rules.map((item) => [item.id, item]));
  requireReport(rules.size === r.settings.rules.length);
  const disabled = r.settings.rules
    .filter((x) => x.checksSpecification && x.setting === false)
    .map((x) => x.id);
  requireReport(same(disabled, r.skippedSpecificationRules));
  const groups = Array.from({ length: r.summary.totalTools }, () => ({
    issues: [] as Finding[],
  }));
  let violation = false,
    incomplete = !groups.length || disabled.length > 0;
  for (const f of r.findings) {
    const rule = rules.get(f.rule);
    requireReport(
      f.toolIndex < groups.length && !!rule && rule.setting !== false
    );
    groups[f.toolIndex].issues.push(f);
    if (f.incomplete) incomplete = true;
    else if (f.provenance === 'specification' && f.originalSeverity === 'error')
      violation = true;
  }
  requireReport(same(aggregateResults(groups), r.summary));
  const errors = r.summary.issuesBySeverity.error;
  requireReport(r.valid === (errors === 0));
  requireReport(
    r.specificationStatus ===
      (violation ? 'fail' : incomplete ? 'incomplete' : 'pass')
  );
  if (r.decision) {
    const { blockingErrors, allowed, applied } = r.decision;
    let previous = -1;
    for (const { issueIndex, expiresAt } of applied) {
      const f = r.findings[issueIndex];
      requireReport(
        issueIndex > previous &&
          f?.severity === 'error' &&
          !f.incomplete &&
          !f.executionFailed &&
          f.provenance !== 'specification' &&
          Number.isFinite(Date.parse(expiresAt)) &&
          new Date(expiresAt).toISOString().slice(0, 19) ===
            expiresAt.slice(0, 19)
      );
      previous = issueIndex;
    }
    requireReport(
      blockingErrors === errors - applied.length &&
        allowed === (blockingErrors === 0)
    );
  }
}

/** Strict input, including when a caller hands back an edited object. */
export function parseReport(input: unknown): PortableReport {
  try {
    const data = typeof input === 'string' ? parseJson(input) : copyJson(input);
    checkBytes(Buffer.byteLength(JSON.stringify(data)));
    const report = reportSchema.parse(data);
    checkConsistency(report);
    return report;
  } catch {
    throw new Error('Invalid report');
  }
}

export async function reportFor(
  job: ReturnType<typeof prepareSnapshot>
): Promise<PortableReport> {
  const { snapshot, ruleSettings } = job;
  const r = await job.run();
  const rules = await loadRules({}, snapshot.specVersion);
  const decision = r.policyDecision;
  return parseReport({
    reportVersion: 1,
    input: {
      contentHash: snapshot.contentHash,
      catalogHash: digest(snapshot.catalog),
      provenance: snapshot.provenance,
    },
    settings: {
      validatorVersion: r.metadata.validatorVersion,
      specVersion: snapshot.specVersion,
      profile: r.metadata.validationProfile,
      rules: rules.map((rule) => ({
        id: rule.id,
        setting: ruleSettings[rule.id] ?? true,
        checksSpecification: checksSpecification(rule),
      })),
    },
    findings: r.tools.flatMap(({ issues }, toolIndex) =>
      issues.map((i) => ({
        toolIndex,
        rule: i.id,
        fingerprint: digest([i.path ?? null, i.message]),
        category: i.category,
        severity: i.severity,
        originalSeverity: i.originalSeverity ?? i.severity,
        provenance: i.provenance,
        incomplete: i.incomplete ?? false,
        executionFailed: executionFailed(i),
      }))
    ),
    summary: r.summary,
    valid: r.valid,
    specificationStatus: r.specificationStatus,
    skippedSpecificationRules: r.skippedSpecificationRules,
    decision: decision
      ? {
          allowed: decision.allowed,
          blockingErrors: decision.blockingErrors,
          applied: decision.applied.map(({ issueIndex, expiresAt }) => ({
            issueIndex,
            expiresAt,
          })),
        }
      : null,
  });
}

export async function createReport(
  input: string | CatalogSnapshot,
  options: ValidateSnapshotOptions = {}
) {
  return reportFor(prepareSnapshot(input, options));
}

function changed<T extends object>(a: T, b: T) {
  return (Object.keys(a) as (keyof T)[]).filter((k) => !same(a[k], b[k]));
}
// Index repeated occurrences separately. Inserting one unrelated issue must
// not turn every subsequent finding into a change.
function indexed(findings: Finding[]) {
  const counts = new Map<string, number>();
  return new Map(
    findings.map((f) => {
      const key = [f.toolIndex, f.rule, f.fingerprint].join('/');
      const occurrence = counts.get(key) ?? 0;
      counts.set(key, occurrence + 1);
      return [key + '/' + occurrence, f] as const;
    })
  );
}
export function compareReports(
  before: string | PortableReport,
  after: string | PortableReport
) {
  const a = parseReport(before),
    b = parseReport(after);
  const input = changed(a.input, b.input),
    settings = changed(a.settings, b.settings);
  type Delta = { field: string; before: unknown; after: unknown };
  const settingsDiff = settings.flatMap<Delta>((field) => {
    if (field !== 'rules')
      return [
        {
          field: String(field),
          before: a.settings[field],
          after: b.settings[field],
        },
      ];
    const old = new Map(a.settings.rules.map((x) => [x.id, x]));
    const next = new Map(b.settings.rules.map((x) => [x.id, x]));
    const changes = [];
    for (const id of new Set([...old.keys(), ...next.keys()]))
      if (!same(old.get(id), next.get(id)))
        changes.push({
          field: 'rules.' + id,
          before: old.get(id) ?? null,
          after: next.get(id) ?? null,
        });
    if (!changes.length)
      return [
        {
          field: 'ruleOrder',
          before: [...old.keys()],
          after: [...next.keys()],
        },
      ];
    return changes;
  });
  const left = indexed(a.findings),
    right = indexed(b.findings);
  const findings = [];
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const old = left.get(key) ?? null,
      next = right.get(key) ?? null;
    if (!same(old, next)) findings.push({ key, before: old, after: next });
  }
  const outcomes = (
    {
      valid,
      specificationStatus,
      skippedSpecificationRules,
      summary,
      decision,
    }: PortableReport,
    index: Map<string, Finding>
  ) => {
    const keys = [...index.keys()];
    return {
      valid,
      specificationStatus,
      skippedSpecificationRules,
      summary,
      decision: decision && {
        ...decision,
        applied: decision.applied.map(({ issueIndex, expiresAt }) => ({
          finding: keys[issueIndex],
          expiresAt,
        })),
      },
    };
  };
  const old = outcomes(a, left),
    next = outcomes(b, right);
  const outcomesChanged = changed(old, next).map((field) => ({
    field,
    before: old[field],
    after: next[field],
  }));
  const comparable = !input.length && !settings.length;
  return {
    equal: comparable && !findings.length && !outcomesChanged.length,
    comparable,
    input,
    inputDiff: input.map((field) => ({
      field,
      before: a.input[field],
      after: b.input[field],
    })),
    settings,
    settingsDiff,
    findings,
    outcomes: outcomesChanged,
  };
}
