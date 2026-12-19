import { z } from 'zod';
import { MCP_SPEC_VERSIONS } from '../core/spec-versions.js';

const reportCount = z.int().nonnegative();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const rule = z.string().regex(/^[A-Z]{2,8}-[0-9]{3}$/);
const revision = z.enum(MCP_SPEC_VERSIONS);
const severity = z.enum(['error', 'warning', 'suggestion']);
const provenance = z.enum(['specification', 'heuristic', 'governance']);
const category = z.enum([
  'schema',
  'security',
  'llm-compatibility',
  'naming',
  'best-practice',
]);
const finding = z.strictObject({
  toolIndex: reportCount,
  rule,
  fingerprint: hash,
  category,
  severity,
  originalSeverity: severity,
  provenance,
  incomplete: z.boolean(),
  executionFailed: z.boolean(),
});
const reportSummary = z.strictObject({
  totalTools: reportCount.max(10000),
  validTools: reportCount,
  issuesByCategory: z.strictObject({
    schema: reportCount,
    security: reportCount,
    'llm-compatibility': reportCount,
    naming: reportCount,
    'best-practice': reportCount,
  }),
  issuesBySeverity: z.strictObject({
    error: reportCount,
    warning: reportCount,
    suggestion: reportCount,
  }),
  issuesByProvenance: z.strictObject({
    specification: reportCount,
    governance: reportCount,
    heuristic: reportCount,
  }),
  maturityScore: reportCount.max(100).nullable(),
  maturityLevel: z
    .enum(['immature', 'moderate', 'mature', 'exemplary'])
    .nullable(),
});
export const reportSchema = z.strictObject({
  reportVersion: z.literal(1),
  input: z.strictObject({
    contentHash: hash,
    catalogHash: hash,
    provenance: z.union([
      z.strictObject({ kind: z.enum(['file', 'library']) }),
      z.strictObject({
        kind: z.literal('discovery'),
        discoverySpecVersion: revision,
      }),
    ]),
  }),
  settings: z.strictObject({
    validatorVersion: z
      .string()
      .regex(/^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$/),
    specVersion: revision,
    profile: z.enum(['governance', 'compliance']),
    rules: z
      .array(
        z.strictObject({
          id: rule,
          setting: z.union([z.boolean(), severity]),
          checksSpecification: z.boolean(),
        })
      )
      .min(1),
  }),
  findings: z.array(finding),
  summary: reportSummary,
  valid: z.boolean(),
  specificationStatus: z.enum(['pass', 'fail', 'incomplete']),
  skippedSpecificationRules: z.array(rule),
  decision: z
    .strictObject({
      allowed: z.boolean(),
      blockingErrors: reportCount,
      applied: z.array(
        z.strictObject({
          issueIndex: reportCount,
          expiresAt: z
            .string()
            .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/),
        })
      ),
    })
    .nullable(),
});
export type PortableReport = z.infer<typeof reportSchema>;
