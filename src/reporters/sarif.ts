import type { ValidationResult, ValidationIssue } from '../types/index.js';
import { isAbsolute, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE_NAME } from '../version.js';

/**
 * SARIF 2.1.0 output format
 * https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
 */
export interface SarifLog {
  $schema: string;
  version: '2.1.0';
  runs: SarifRun[];
}

export interface SarifRun {
  properties?: Record<string, unknown>;
  tool: {
    driver: {
      name: string;
      version: string;
      informationUri?: string;
      rules: SarifRule[];
    };
  };
  results: SarifResult[];
}

export interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
  defaultConfiguration?: {
    level: 'error' | 'warning' | 'note';
  };
  properties?: Record<string, unknown>;
}

export interface SarifResult {
  ruleId: string;
  level: 'error' | 'warning' | 'note';
  message: { text: string };
  properties?: Record<string, unknown>;
  locations?: Array<{
    physicalLocation?: {
      artifactLocation?: { uri?: string };
    };
    logicalLocations?: Array<{
      name?: string;
      kind?: string;
      fullyQualifiedName?: string;
    }>;
  }>;
}

/**
 * Map severity to SARIF level
 */
function severityToSarifLevel(severity: string): 'error' | 'warning' | 'note' {
  switch (severity) {
    case 'error':
      return 'error';
    case 'warning':
      return 'warning';
    default:
      return 'note';
  }
}

/**
 * Format validation results as SARIF 2.1.0
 */
export function formatSarifOutput(result: ValidationResult): string {
  // Collect unique rules from all issues
  const uniqueRules = new Map<string, ValidationIssue>();
  for (const toolResult of result.tools) {
    for (const issue of toolResult.issues) {
      if (!uniqueRules.has(issue.id)) {
        uniqueRules.set(issue.id, issue);
      }
    }
  }

  const rules: SarifRule[] = Array.from(uniqueRules.values()).map((issue) => ({
    id: issue.id,
    name: issue.id,
    shortDescription: { text: issue.message },
    defaultConfiguration: {
      level: severityToSarifLevel(issue.severity),
    },
    properties: { provenance: issue.provenance ?? 'governance' },
  }));

  const results: SarifResult[] = [];
  const applied = new Map(
    result.policyDecision?.applied.map((item) => [item.issueIndex, item])
  );
  for (const toolResult of result.tools) {
    const source = toolResult.tool.source;
    const path = source?.type === 'file' ? source.location : undefined;
    const local =
      path && isAbsolute(path) ? relative(process.cwd(), path) : path;
    const uri =
      local &&
      (isAbsolute(local) || local.startsWith('..' + sep)) &&
      path &&
      isAbsolute(path)
        ? pathToFileURL(path).href
        : local?.split(sep).map(encodeURIComponent).join('/');
    for (const issue of toolResult.issues) {
      results.push({
        ruleId: issue.id,
        level: severityToSarifLevel(issue.severity),
        message: { text: issue.message },
        properties: {
          provenance: issue.provenance ?? 'governance',
          ...(applied.has(results.length)
            ? { exception: applied.get(results.length) }
            : {}),
          originalSeverity: issue.originalSeverity,
          suggestion: issue.suggestion,
          documentation: issue.documentation,
          incomplete: issue.incomplete,
        },
        locations: [
          {
            ...(uri ? { physicalLocation: { artifactLocation: { uri } } } : {}),
            logicalLocations: [
              {
                name: issue.tool,
                kind: 'tool',
                fullyQualifiedName: issue.path
                  ? `${issue.tool}.${issue.path}`
                  : issue.tool,
              },
            ],
          },
        ],
      });
    }
  }

  const sarif: SarifLog = {
    $schema:
      'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        properties: {
          specificationStatus: result.specificationStatus,
          skippedSpecificationRules: result.skippedSpecificationRules,
          ...(result.policyDecision
            ? { policyDecision: result.policyDecision }
            : {}),
          valid: result.valid,
        },
        tool: {
          driver: {
            name: PACKAGE_NAME,
            version: result.metadata.validatorVersion,
            informationUri:
              'https://github.com/chief-builder/mcp_tool_description_validator',
            rules,
          },
        },
        results,
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}
