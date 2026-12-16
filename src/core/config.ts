/**
 * Configuration loading and management for MCP Tool Validator
 *
 * Uses cosmiconfig for flexible config file discovery and loading.
 * Supports: mcp-validate.config.yaml, mcp-validate.config.json, .mcp-validaterc, etc.
 */

import { readFile } from 'node:fs/promises';
import { cosmiconfig } from 'cosmiconfig';
import { z } from 'zod';
import type {
  ValidatorConfig,
  RuleConfig,
  OutputConfig,
  MCPSpecVersion,
  ValidationProfile,
} from '../types/index.js';
import {
  DEFAULT_MCP_SPEC_VERSION,
  MCP_SPEC_VERSIONS,
} from './spec-versions.js';
import { resolveLLMConfig } from '../llm/defaults.js';
import { requireJson } from './policy-decision.js';
import { getRuleProvenance } from './rule-engine.js';
import { RULES } from '../rules/index.js';

// ============================================================================
// Default Configuration
// ============================================================================

/**
 * Default output configuration
 */
const DEFAULT_OUTPUT: OutputConfig = {
  format: 'human',
  verbose: false,
  color: true,
};

/**
 * Default MCP spec version to validate against
 */
const DEFAULT_SPEC_VERSION: MCPSpecVersion = DEFAULT_MCP_SPEC_VERSION;
const DEFAULT_PROFILE: ValidationProfile = 'governance';

/**
 * Default rule configurations: every registered rule enabled with its
 * default severity. Derived from the registry so it cannot drift.
 */
const DEFAULT_RULES: RuleConfig = Object.fromEntries(
  Object.keys(RULES).map((ruleId) => [ruleId, true])
);

// ============================================================================
// Configuration Loading
// ============================================================================

/**
 * Module name for cosmiconfig search
 */
const MODULE_NAME = 'mcp-validate';

/**
 * Create a cosmiconfig explorer for configuration discovery
 */
function createExplorer() {
  return cosmiconfig(MODULE_NAME, {
    searchPlaces: [
      // YAML variants (preferred)
      `${MODULE_NAME}.config.yaml`,
      `${MODULE_NAME}.config.yml`,
      // JSON variants
      `${MODULE_NAME}.config.json`,
      // RC file variants
      `.${MODULE_NAME}rc`,
      `.${MODULE_NAME}rc.yaml`,
      `.${MODULE_NAME}rc.yml`,
      `.${MODULE_NAME}rc.json`,
      // Package.json
      'package.json',
    ],
    packageProp: MODULE_NAME,
  });
}

// ============================================================================
// Configuration Validation
// ============================================================================

/**
 * Rule setting: boolean enables/disables, severity string overrides severity.
 * 'off'/'on' are accepted as aliases for false/true (common in YAML configs).
 */
const ruleSettingSchema = z
  .union([z.boolean(), z.enum(['error', 'warning', 'suggestion', 'off', 'on'])])
  .transform((value) => {
    if (value === 'off') return false;
    if (value === 'on') return true;
    return value;
  });

const outputSchema = z.strictObject({
  format: z.enum(['human', 'json', 'sarif']).optional(),
  verbose: z.boolean().optional(),
  color: z.boolean().optional(),
});

const llmSchema = z.strictObject({
  enabled: z.boolean().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  timeout: z.number().int().positive().optional(),
});

// A YAML section containing only comments parses to null; treat as absent.
const nullableSection = <T extends z.ZodType>(schema: T) =>
  z
    .union([schema, z.null()])
    .optional()
    .transform((value) => (value === null ? undefined : value));

// Unknown rule IDs (typos, retired rules) would otherwise be silently
// ignored, leaving the user believing a rule is configured.
const rulesSchema = z
  .preprocess(
    (raw, ctx) => {
      // The record parser strips __proto__ before refinements run.
      if (raw && typeof raw === 'object' && Object.hasOwn(raw, '__proto__'))
        ctx.addIssue({
          code: 'custom',
          message: 'Unknown rule ID "__proto__"',
        });
      return raw;
    },
    z.record(z.string(), ruleSettingSchema)
  )
  .superRefine((rules, ctx) => {
    for (const id of Object.keys(rules)) {
      if (!Object.hasOwn(RULES, id)) {
        ctx.addIssue({
          code: 'custom',
          path: [id],
          message: `Unknown rule ID "${id}"`,
        });
      }
    }
  });

const policyVersionSchema = z
  .literal(1, { error: 'Expected policyVersion 1' })
  .optional();

// Check the host layer before a request can overlay it. Do not parse or
// change unrelated host settings at startup.
export function snapshotServerConfig(config: ValidatorConfig): ValidatorConfig {
  // A marker may be inherited or non-enumerable on a programmatic host.
  const { policyVersion, ...settings } = config;
  if (!policyVersionSchema.safeParse(policyVersion).success) {
    throw new Error('Invalid server configuration: expected policyVersion 1');
  }
  return policyVersion === undefined
    ? settings
    : { ...settings, policyVersion };
}

const userConfigSchema = z.strictObject({
  policyVersion: policyVersionSchema,
  rules: nullableSection(rulesSchema),
  output: nullableSection(outputSchema),
  specVersion: z.enum(MCP_SPEC_VERSIONS).optional(),
  discoverySpecVersion: z.enum(MCP_SPEC_VERSIONS).optional(),
  profile: z.enum(['compliance', 'governance']).optional(),
  llm: nullableSection(llmSchema),
});

const exceptionSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_.-]+$/),
  tool: z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/),
  rule: z
    .string()
    .refine(
      (id) =>
        Object.hasOwn(RULES, id) &&
        getRuleProvenance(RULES[id]) !== 'specification'
    ),
  reason: z.string().trim().min(1),
  catalogDigest: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.iso
    .datetime()
    .refine(
      (value) =>
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
        Number.isFinite(Date.parse(value))
    ),
});
const exceptions = z.array(exceptionSchema).refine((records) => {
  const ids = new Set(records.map((e) => e.id));
  const targets = new Set(
    records.map((e) => JSON.stringify([e.catalogDigest, e.tool, e.rule]))
  );
  return ids.size === records.length && targets.size === records.length;
});

const operatorSchema = userConfigSchema
  .omit({ output: true, llm: true })
  .extend({
    policyVersion: z.literal(1),
    lock: z.literal(true),
    exceptions: exceptions.optional(),
    rules: rulesSchema.optional(),
  });
export type OperatorPolicy = z.output<typeof operatorSchema>;

export function parseOperatorPolicy(raw: unknown): OperatorPolicy {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !Object.hasOwn(raw, 'policyVersion') ||
    !Object.hasOwn(raw, 'lock') ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(raw))
  )
    throw new Error('Invalid operator policy');
  try {
    requireJson(raw);
  } catch {
    throw new Error('Invalid operator policy');
  }
  const parsed = operatorSchema.safeParse(raw);
  if (!parsed.success) throw new Error('Invalid operator policy');
  return parsed.data;
}

export async function readOperatorPolicy(path: string | undefined) {
  if (path === undefined) return undefined;
  try {
    return parseOperatorPolicy(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    throw new Error('Invalid or unreadable operator policy');
  }
}

export function lockedConfig(policy: OperatorPolicy): ValidatorConfig {
  const config = mergeConfig({
    policyVersion: 1,
    profile: policy.profile,
    rules: policy.rules,
    specVersion: policy.specVersion,
    discoverySpecVersion: policy.discoverySpecVersion,
  });
  config.discoverySpecVersion ??= config.specVersion;
  return config;
}

export function checkLayer(base: ValidatorConfig, layer: ConfigOverrides) {
  for (const field of [
    'profile',
    'specVersion',
    'discoverySpecVersion',
  ] as const) {
    if (layer[field] !== undefined && layer[field] !== base[field])
      throw new Error('Policy conflict in ' + field);
  }
  for (const [id, value] of Object.entries(layer.rules ?? {})) {
    if (value !== base.rules[id])
      throw new Error('Policy conflict in rules.' + id);
  }
}

async function lockedFile(
  path: string,
  base: ValidatorConfig
): Promise<LoadConfigResult> {
  let layer: Partial<ValidatorConfig>;
  try {
    if (!path) throw new Error();
    const file = await createExplorer().load(path);
    layer =
      file && !file.isEmpty
        ? validateUserConfig(file.config, 'explicit configuration')
        : {};
  } catch {
    throw new Error('Invalid or unreadable explicit configuration');
  }
  checkLayer(base, layer);
  return {
    config: mergeConfig({
      ...base,
      output: { ...base.output, ...layer.output },
      llm: layer.llm,
    }),
    filepath: path,
  };
}

// Remote callers of the HTTP service may tune rules and reporting, but not
// the LLM section: it selects a provider endpoint and credentials, which
// would let any client send the server's API key to a host of its choice.
const requestConfigSchema = userConfigSchema.omit({ llm: true });

/**
 * Inline configuration overrides (e.g. from CLI flags). Unlike a full
 * ValidatorConfig, every section may be partial.
 */
export interface ConfigOverrides {
  policyVersion?: ValidatorConfig['policyVersion'];
  rules?: RuleConfig;
  output?: Partial<OutputConfig>;
  specVersion?: MCPSpecVersion;
  discoverySpecVersion?: MCPSpecVersion;
  profile?: ValidationProfile;
  llm?: Partial<NonNullable<ValidatorConfig['llm']>>;
}

/**
 * Validate and normalize a raw user config object.
 * Rejects unknown keys and invalid rule settings with a readable error,
 * and normalizes 'off'/'on' rule values to booleans.
 *
 * @throws Error with a human-readable message when the config is invalid
 */
export function validateUserConfig(
  raw: unknown,
  source: string
): Partial<ValidatorConfig> {
  const result = userConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(formatConfigIssues(source, result.error.issues));
  }
  return result.data as Partial<ValidatorConfig>;
}

/**
 * Validate and normalize configuration supplied by an untrusted remote
 * caller (the HTTP service). Same rules as validateUserConfig, except the
 * `llm` section is rejected.
 *
 * @throws Error with a human-readable message when the config is invalid
 */
export function validateRequestConfig(raw: unknown): ConfigOverrides {
  const result = requestConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(formatConfigIssues('HTTP request', result.error.issues));
  }
  return result.data as ConfigOverrides;
}

function formatConfigIssues(
  source: string,
  issues: readonly { path: PropertyKey[]; message: string }[]
): string {
  const details = issues
    .map((issue) => {
      const path = issue.path.map(String).join('.') || '(root)';
      return `  - ${path}: ${issue.message}`;
    })
    .join('\n');
  return `Invalid configuration in ${source}:\n${details}`;
}

/**
 * Result from loading configuration
 */
export interface LoadConfigResult {
  /** The merged configuration */
  config: ValidatorConfig;
  /** Path to the config file that was loaded, or null if using defaults */
  filepath: string | null;
}

/**
 * Load configuration from various sources using cosmiconfig.
 *
 * Searches for configuration in the following order:
 * 1. Explicit config path (if provided)
 * 2. mcp-validate.config.yaml / mcp-validate.config.yml
 * 3. mcp-validate.config.json
 * 4. .mcp-validaterc (YAML or JSON)
 * 5. .mcp-validaterc.yaml / .mcp-validaterc.yml
 * 6. .mcp-validaterc.json
 * 7. "mcp-validate" key in package.json
 *
 * @param configPath - Optional explicit path to config file
 * @returns The loaded configuration merged with defaults, and the filepath
 */
export async function loadConfig(
  configPath?: string
): Promise<LoadConfigResult> {
  const { layer, filepath } = await loadConfigLayer(configPath);
  return { config: layer ? mergeConfig(layer) : getDefaultConfig(), filepath };
}

// Keep explicitly supplied settings distinct from defaults for offline imports.
export async function loadConfigLayer(configPath?: string) {
  const explorer = createExplorer();

  const result = configPath
    ? await explorer.load(configPath)
    : await explorer.search();

  if (result && !result.isEmpty) {
    const userConfig = validateUserConfig(result.config, result.filepath);
    return {
      layer: userConfig,
      filepath: result.filepath,
    };
  }

  // No config file found, use defaults
  return {
    layer: undefined,
    filepath: null,
  };
}

/**
 * Resolve the effective configuration: load from an explicit path (or
 * discover via cosmiconfig search), then overlay inline overrides
 * per-section so overrides only replace the keys they actually set.
 *
 * @param configPath - Optional explicit path to a config file
 * @param overrides - Inline overrides (e.g. from CLI flags)
 * @param options.discover - Search the working directory for a config file
 *   when no explicit path is given (default true). Pass false to start from
 *   the built-in defaults without touching the filesystem.
 */
export async function resolveConfig(
  configPath?: string,
  overrides?: ConfigOverrides,
  options: { discover?: boolean; operatorPolicy?: OperatorPolicy } = {}
): Promise<LoadConfigResult> {
  const locked =
    options.operatorPolicy === undefined
      ? undefined
      : lockedConfig(parseOperatorPolicy(options.operatorPolicy));
  const { config, filepath } = locked
    ? configPath === undefined
      ? { config: locked, filepath: null }
      : await lockedFile(configPath, locked)
    : configPath !== undefined || options.discover !== false
      ? await loadConfig(configPath)
      : { config: getDefaultConfig(), filepath: null };

  if (!overrides) {
    return { config, filepath };
  }

  overrides = validateUserConfig(overrides, 'inline configuration');
  if (locked) checkLayer(locked, overrides);
  const resolved: ValidatorConfig = {
    rules: { ...config.rules, ...(overrides.rules ?? {}) },
    output: { ...config.output, ...(overrides.output ?? {}) },
    specVersion: overrides.specVersion ?? config.specVersion,
    discoverySpecVersion:
      overrides.discoverySpecVersion ?? config.discoverySpecVersion,
    profile: overrides.profile ?? config.profile,
  };
  const version = overrides.policyVersion ?? config.policyVersion;
  if (version !== undefined) resolved.policyVersion = version;
  if (overrides.llm || config.llm) {
    const changed =
      overrides.llm?.provider &&
      overrides.llm.provider !== config.llm?.provider;
    resolved.llm = resolveLLMConfig({
      ...config.llm,
      ...(changed
        ? { model: undefined, apiKey: undefined, baseUrl: undefined }
        : {}),
      ...overrides.llm,
    });
  }

  return { config: resolved, filepath };
}

// ============================================================================
// Configuration Merging
// ============================================================================

/**
 * Deep merge user configuration with defaults.
 *
 * Merging rules:
 * - User rules override default rules (false disables, severity overrides)
 * - User output settings override defaults
 * - LLM config is only present if user provides it
 *
 * @param userConfig - Partial user configuration
 * @returns Complete merged configuration
 */
export function mergeConfig(
  userConfig: Partial<ValidatorConfig>
): ValidatorConfig {
  userConfig = validateUserConfig(userConfig, 'configuration');
  const defaultConfig = getDefaultConfig();

  // Merge rules: start with defaults, overlay user rules
  const mergedRules: RuleConfig = {
    ...defaultConfig.rules,
    ...(userConfig.rules ?? {}),
  };

  // Merge output: start with defaults, overlay user settings
  const mergedOutput: OutputConfig = {
    ...defaultConfig.output,
    ...(userConfig.output ?? {}),
  };

  // Build the merged config
  const mergedConfig: ValidatorConfig = {
    rules: mergedRules,
    output: mergedOutput,
    specVersion: userConfig.specVersion ?? defaultConfig.specVersion,
    discoverySpecVersion: userConfig.discoverySpecVersion,
    profile: userConfig.profile ?? defaultConfig.profile,
  };

  if (userConfig.policyVersion !== undefined) {
    mergedConfig.policyVersion = userConfig.policyVersion;
  }

  // Only include LLM config if user provides it; fill omitted fields
  // (provider, model, timeout) with defaults.
  if (userConfig.llm) {
    mergedConfig.llm = resolveLLMConfig(userConfig.llm);
  }

  return mergedConfig;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get a fresh copy of the default configuration.
 *
 * @returns Default ValidatorConfig with all rules enabled
 */
export function getDefaultConfig(): ValidatorConfig {
  return {
    rules: { ...DEFAULT_RULES },
    output: { ...DEFAULT_OUTPUT },
    specVersion: DEFAULT_SPEC_VERSION,
    profile: DEFAULT_PROFILE,
  };
}

/**
 * Get the default rules configuration.
 *
 * @returns Default RuleConfig with all rules enabled
 */
export function getDefaultRules(): RuleConfig {
  return { ...DEFAULT_RULES };
}
