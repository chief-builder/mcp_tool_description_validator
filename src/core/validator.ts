/**
 * Core Validator Module
 *
 * Main validation orchestrator that coordinates configuration loading,
 * rule execution, and result aggregation.
 */

import { catalogIdentity, decidePolicy } from './policy-decision.js';
import { relative } from 'node:path';
import type {
  ToolDefinition,
  ValidationResult,
  ValidationMetadata,
  ToolValidationResult,
  MCPSpecVersion,
} from '../types/index.js';
import {
  resolveConfig,
  parseOperatorPolicy,
  type OperatorPolicy,
  type ConfigOverrides,
} from './config.js';
import { loadRules } from './rule-loader.js';
import {
  executeRules,
  checksSpecification,
  aggregateResults,
  flattenIssues,
} from './rule-engine.js';
import { parseFile } from '../parsers/file.js';
import { fetchToolsFromServer } from '../parsers/mcp-client.js';
import { analyzeTools } from '../llm/analyzer.js';

import { VERSION as VALIDATOR_VERSION } from '../version.js';
import { DEFAULT_MCP_SPEC_VERSION } from './spec-versions.js';

/**
 * Options for validation functions.
 */
export interface ValidateOptions {
  /** Trusted host input. Never forward request fields here. */
  operatorPolicy?: OperatorPolicy;
  /** Inline config overrides (sections may be partial) */
  config?: ConfigOverrides;
  /** Load config from file path */
  configPath?: string;
  /**
   * Search the working directory for a config file when `configPath` is
   * not set (default true). Set to false to use only the built-in defaults
   * plus `config`, e.g. when the caller has already resolved its config.
   */
  discoverConfig?: boolean;
  /** Live discovery timeout (modern total, legacy per operation) in milliseconds (default 30000). */
  timeout?: number;
  /** Reproducibility context for live-server discovery. */
  runContext?: {
    serverEndpoint: string;
    discoverySpecVersion: MCPSpecVersion;
    authenticationScope: 'none' | 'unknown';
    toolExecutionPerformed: boolean;
  };
}

/**
 * Validate tool definitions directly.
 *
 * This is the main entry point for programmatic validation.
 * Validates an array of tool definitions and returns a complete validation result.
 *
 * @param tools - Array of tool definitions to validate
 * @param options - Optional configuration overrides
 * @returns Complete validation result with issues, summary, and metadata
 *
 * @example
 * ```typescript
 * import { validate } from 'mcp-tool-description-validator';
 *
 * const tools = [{
 *   name: 'my-tool',
 *   description: 'Does something useful',
 *   inputSchema: { type: 'object', properties: {} },
 *   source: { type: 'file', location: 'tools.json', raw: {} }
 * }];
 *
 * const result = await validate(tools);
 * if (!result.valid) {
 *   console.log('Validation errors:', result.issues);
 * }
 * ```
 */
export async function validate(
  tools: ToolDefinition[],
  options: ValidateOptions = {}
): Promise<ValidationResult> {
  const startTime = Date.now();
  const operatorPolicy =
    options.operatorPolicy === undefined
      ? undefined
      : parseOperatorPolicy(options.operatorPolicy);

  // Load config (explicit path or cosmiconfig discovery) and overlay
  // inline overrides per-section so they don't clobber file settings.
  const { config, filepath } = await resolveConfig(
    options.configPath,
    options.config,
    { discover: options.discoverConfig, operatorPolicy }
  );

  // Load enabled rules based on config and targeted spec version
  const specVersion = config.specVersion ?? DEFAULT_MCP_SPEC_VERSION;
  const applicable = await loadRules({}, specVersion);
  const skippedSpecificationRules = applicable
    .filter((r) => config.rules[r.id] === false && checksSpecification(r))
    .map((r) => r.id);
  const rules = applicable.filter((r) => config.rules[r.id] !== false);

  const identity = operatorPolicy
    ? catalogIdentity(tools, specVersion)
    : undefined;
  // Execute rules against all tools
  const toolResults = executeRules(
    tools,
    rules,
    config.rules,
    config.profile ?? 'governance',
    specVersion
  );

  // Build per-tool results
  const toolValidationResults: ToolValidationResult[] = toolResults.map(
    (tr) => ({
      name: tr.tool.name,
      valid: !tr.issues.some((i) => i.severity === 'error'),
      tool: tr.tool,
      issues: tr.issues,
    })
  );

  // Optional LLM-assisted analysis. A failure here (missing provider
  // package, network error) must not discard the static results.
  let llmAnalysisUsed = false;
  let llmAnalysisError: string | undefined;
  if (config.llm?.enabled && tools.length) {
    try {
      // Keep positional identity even when several entries share a name.
      const analyses = [];
      for (const tool of tools) {
        const single = await analyzeTools([tool], { config: config.llm });
        analyses.push(single.get(tool.name));
      }
      for (const [index, toolResult] of toolValidationResults.entries()) {
        const analysis = analyses[index];
        if (analysis) {
          toolResult.llmAnalysis = analysis;
        }
      }
      llmAnalysisUsed = true;
    } catch (error) {
      llmAnalysisError = error instanceof Error ? error.message : String(error);
    }
  }

  // Aggregate summary statistics
  const summary = aggregateResults(toolResults);
  const allIssues = flattenIssues(toolResults);
  // A policy may accept a known violation. It cannot certify a skipped check.
  const violation = allIssues.some(
    (i) =>
      i.provenance === 'specification' &&
      !i.incomplete &&
      (i.originalSeverity ?? i.severity) === 'error'
  );
  const incomplete =
    tools.length === 0 ||
    skippedSpecificationRules.length > 0 ||
    allIssues.some((i) => i.incomplete);
  const specificationStatus = violation
    ? 'fail'
    : incomplete
      ? 'incomplete'
      : 'pass';
  const compliant = specificationStatus === 'pass';

  // Build metadata
  const metadata: ValidationMetadata = {
    validatorVersion: VALIDATOR_VERSION,
    mcpSpecVersion: specVersion,
    validationProfile: config.profile ?? 'governance',
    timestamp: new Date().toISOString(),
    duration: Date.now() - startTime,
    // Relative to the working directory so reports do not embed
    // machine-specific absolute paths.
    configUsed: filepath ? relative(process.cwd(), filepath) : '',
    llmAnalysisUsed,
    ...(options.runContext
      ? {
          discoverySpecVersion: options.runContext.discoverySpecVersion,
          serverEndpoint: options.runContext.serverEndpoint,
          authenticationScope: options.runContext.authenticationScope,
          toolExecutionPerformed: options.runContext.toolExecutionPerformed,
        }
      : {}),
    ...(llmAnalysisError !== undefined ? { llmAnalysisError } : {}),
  };

  return {
    ...(operatorPolicy && identity
      ? { policyDecision: decidePolicy(identity, operatorPolicy, allIssues) }
      : {}),
    valid: summary.issuesBySeverity.error === 0,
    compliant,
    specificationStatus,
    skippedSpecificationRules,
    summary,
    issues: allIssues,
    tools: toolValidationResults,
    metadata,
  };
}

/**
 * Validate tool definitions from a file (JSON or YAML).
 *
 * Loads and parses the file, then validates all tool definitions found.
 * Supports single tool, array of tools, or manifest format.
 *
 * @param filePath - Path to the file to validate
 * @param options - Optional configuration overrides
 * @returns Complete validation result
 *
 * @example
 * ```typescript
 * import { validateFile } from 'mcp-tool-description-validator';
 *
 * const result = await validateFile('./tools.json');
 * console.log(`Validated ${result.summary.totalTools} tools`);
 * ```
 */
export async function validateFile(
  filePath: string,
  options: ValidateOptions = {}
): Promise<ValidationResult> {
  const operatorPolicy =
    options.operatorPolicy === undefined
      ? undefined
      : parseOperatorPolicy(options.operatorPolicy);
  const tools = await parseFile(filePath);
  return validate(tools, { ...options, operatorPolicy });
}

/**
 * Validate tool definitions from a live MCP server.
 *
 * Connects to the server, retrieves tool definitions, and validates them.
 * Supports both STDIO and HTTP transports.
 *
 * @param serverUrl - Server URL (http/https) or command to execute (for STDIO)
 * @param options - Optional configuration overrides
 * @returns Complete validation result
 *
 * @example
 * ```typescript
 * import { validateServer } from 'mcp-tool-description-validator';
 *
 * // HTTP server
 * const result = await validateServer('http://localhost:3000/mcp');
 *
 * // STDIO server
 * const result = await validateServer('node ./my-server.js');
 * ```
 */
export async function validateServer(
  serverUrl: string,
  options: ValidateOptions = {}
): Promise<ValidationResult> {
  const operatorPolicy =
    options.operatorPolicy === undefined
      ? undefined
      : parseOperatorPolicy(options.operatorPolicy);
  const { config } = await resolveConfig(options.configPath, options.config, {
    operatorPolicy,
    discover: options.discoverConfig,
  });
  const discoverySpecVersion =
    config.discoverySpecVersion ??
    config.specVersion ??
    DEFAULT_MCP_SPEC_VERSION;
  const tools = await fetchToolsFromServer({
    server: serverUrl,
    specVersion: discoverySpecVersion,
    timeout: options.timeout,
  });
  return validate(tools, {
    ...options,
    operatorPolicy,
    config,
    runContext: {
      serverEndpoint: serverUrl,
      discoverySpecVersion,
      authenticationScope:
        serverUrl.startsWith('http://') || serverUrl.startsWith('https://')
          ? 'none'
          : 'unknown',
      toolExecutionPerformed: false,
    },
  });
}
