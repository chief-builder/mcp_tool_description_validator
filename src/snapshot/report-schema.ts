import { z } from 'zod';
import { MCP_SPEC_VERSIONS } from '../core/spec-versions.js';

const count = z.int().nonnegative();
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
  toolIndex: count,
  rule,
  fingerprint: hash,
  category,
  severity,
  originalSeverity: severity,
  provenance,
  incomplete: z.boolean(),
  executionFailed: z.boolean(),
});
const summary = z.strictObject({
  totalTools: count.max(10000),
  validTools: count,
  issuesByCategory: z.strictObject({
    schema: count,
    security: count,
    'llm-compatibility': count,
    naming: count,
    'best-practice': count,
  }),
  issuesBySeverity: z.strictObject({
    error: count,
    warning: count,
    suggestion: count,
  }),
  issuesByProvenance: z.strictObject({
    specification: count,
    governance: count,
    heuristic: count,
  }),
  maturityScore: count.max(100).nullable(),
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
  summary,
  valid: z.boolean(),
  specificationStatus: z.enum(['pass', 'fail', 'incomplete']),
  skippedSpecificationRules: z.array(rule),
  decision: z
    .strictObject({
      allowed: z.boolean(),
      blockingErrors: count,
      applied: z.array(
        z.strictObject({
          issueIndex: count,
          expiresAt: z
            .string()
            .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/),
        })
      ),
    })
    .nullable(),
});
export type PortableReport = z.infer<typeof reportSchema>;
