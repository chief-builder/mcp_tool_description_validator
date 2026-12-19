#!/usr/bin/env node
/**
 * MCP Tool Validator - CLI Entry Point
 *
 * Command-line interface for validating MCP tool definitions.
 */

import {
  readBounded,
  snapshotFromFile,
  snapshotFromServer,
  writeSnapshot,
} from './snapshot/index.js';
import { reportFor, compareReports } from './snapshot/report.js';
import { prepareSnapshot, type SnapshotConfig } from './snapshot/validate.js';
import { parseJson, parseYaml } from './snapshot/data.js';
import { extname } from 'node:path';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Command, InvalidArgumentError, Option } from 'commander';
import chalk from 'chalk';
import { validateFile, validateServer } from './core/validator.js';
import {
  resolveConfig,
  loadConfigLayer,
  getDefaultConfig,
  mergeConfig,
  validateRequestConfig,
  readOperatorPolicy,
  type OperatorPolicy,
  type ConfigOverrides,
} from './core/config.js';
import { VERSION } from './version.js';
import { MCP_SPEC_VERSIONS } from './core/spec-versions.js';
import { RULES } from './rules/index.js';
import { resolveLLMConfig } from './llm/defaults.js';
import { DEFAULT_HOST, DEFAULT_PORT, startServer } from './service/server.js';
import {
  formatHumanOutput,
  formatJsonOutput,
  formatSarifOutput,
} from './reporters/index.js';
import type {
  LLMConfig,
  ValidatorConfig,
  OutputConfig,
  IssueSeverity,
  MCPSpecVersion,
  ValidationProfile,
} from './types/index.js';

const program = new Command();
// Commander retains only the final scalar setting. Observe occurrences
// before dispatch so an earlier conflicting flag cannot be hidden.
const supplied: Array<[string, string]> = [];
function trackFlags(command: Command, fields: string[]) {
  for (const field of fields)
    command.on('option:' + field, (value: string) =>
      supplied.push([field, value])
    );
}
function checkLockedFlags() {
  const seen = new Map<string, unknown>();
  for (const [field, value] of supplied) {
    let key = field;
    let setting: unknown = value;
    if (field === 'rule') {
      const entry = Object.entries(
        parseRuleOverrides(collectRules(value, {}))
      )[0];
      key = 'rules.' + entry[0];
      setting = entry[1];
    }
    if (
      seen.has(key) &&
      (field === 'snapshot' ||
        field === 'policy' ||
        field === 'config' ||
        seen.get(key) !== setting)
    )
      throw new Error('Policy conflict in ' + field);
    seen.set(key, setting);
  }
}

/**
 * Collect multiple --rule options into a record.
 */
export function collectRules(
  value: string,
  previous: Record<string, string>
): Record<string, string> {
  const eqIndex = value.indexOf('=');
  if (eqIndex === -1) {
    // Invalid format, just store as-is with empty value
    previous[value] = '';
    return previous;
  }
  const id = value.slice(0, eqIndex);
  const setting = value.slice(eqIndex + 1);
  Object.defineProperty(previous, id, {
    value: setting,
    enumerable: true,
    configurable: true,
    writable: true,
  });
  return previous;
}

/**
 * Parse rule settings from CLI into config format.
 *
 * @throws Error for an unknown rule ID or an unrecognized setting
 */
export function parseRuleOverrides(
  ruleOverrides: Record<string, string>
): Record<string, boolean | IssueSeverity> {
  const rules: Record<string, boolean | IssueSeverity> = {};

  for (const [id, setting] of Object.entries(ruleOverrides)) {
    if (!Object.hasOwn(RULES, id)) {
      throw new Error(`--rule: unknown rule ID "${id}"`);
    }
    const normalizedSetting = setting.toLowerCase();
    if (normalizedSetting === 'off' || normalizedSetting === 'false') {
      rules[id] = false;
    } else if (normalizedSetting === 'on' || normalizedSetting === 'true') {
      rules[id] = true;
    } else if (
      normalizedSetting === 'error' ||
      normalizedSetting === 'warning' ||
      normalizedSetting === 'suggestion'
    ) {
      rules[id] = normalizedSetting as IssueSeverity;
    } else {
      throw new Error(
        `--rule ${id}: invalid setting "${setting}" (use on, off, error, warning, or suggestion)`
      );
    }
  }

  return rules;
}

/**
 * Apply --llm / --llm-provider on top of the configured LLM settings.
 * A provider chosen on the command line also replaces the configured
 * model, unless the config names a model for that same provider.
 */
export function enableLLM(
  configured: LLMConfig | undefined,
  provider: string | undefined
): LLMConfig {
  const switchingProvider =
    provider !== undefined && provider !== configured?.provider;
  return resolveLLMConfig({
    ...configured,
    enabled: true,
    ...(provider ? { provider } : {}),
    ...(switchingProvider
      ? { model: '', apiKey: undefined, baseUrl: undefined }
      : {}),
  });
}

/**
 * Parse --timeout as a positive integer number of milliseconds.
 */
export function parseTimeout(value: string): number {
  const ms = Number(value);
  if (!Number.isInteger(ms) || ms <= 0) {
    throw new InvalidArgumentError(
      'Must be a positive integer (milliseconds).'
    );
  }
  return ms;
}

/**
 * CLI options interface.
 */
export interface CLIOptions {
  server?: string;
  snapshot?: string;
  report?: boolean;
  format: 'human' | 'json' | 'sarif';
  config?: string;
  policy?: string;
  specVersion?: MCPSpecVersion;
  discoverySpecVersion?: MCPSpecVersion;
  profile?: ValidationProfile;
  rule: Record<string, string>;
  llm?: boolean;
  llmProvider?: string;
  timeout?: number;
  verbose?: boolean;
  quiet?: boolean;
  ci?: boolean;
  color: boolean;
}

/**
 * Run the validation based on CLI arguments.
 */
async function runValidation(
  file: string | undefined,
  options: CLIOptions
): Promise<void> {
  const offline = options.snapshot !== undefined;
  if (
    options.report &&
    (!offline || program.getOptionValueSource('format') === 'cli')
  )
    throw new Error('Use --report with --snapshot and without --format');
  if (
    offline &&
    (file !== undefined ||
      options.server !== undefined ||
      !options.snapshot ||
      options.llm ||
      options.llmProvider !== undefined ||
      options.discoverySpecVersion !== undefined ||
      options.timeout !== undefined)
  )
    throw new Error('Invalid snapshot options');
  if (file && options.server)
    throw new Error('Provide either a file or --server, never both');
  // Must have either file or --server
  if (!offline && !file && !options.server) {
    console.error(
      chalk.red('Error:'),
      'Must provide a file path or --server option'
    );
    process.exitCode = 2;
    return;
  }

  // Build overrides from options the user actually set, so config-file
  // settings survive when the corresponding flag was not passed.
  const explicitOutput: Partial<OutputConfig> = {};
  if (program.getOptionValueSource('format') === 'cli') {
    explicitOutput.format = options.format;
  }
  if (options.verbose !== undefined) {
    explicitOutput.verbose = options.verbose;
  }
  if (program.getOptionValueSource('color') === 'cli') {
    explicitOutput.color = options.color !== false;
  }

  const overrides: ConfigOverrides = {
    output: explicitOutput,
    rules: parseRuleOverrides(options.rule || {}),
  };
  // Only override the spec version when the flag was passed explicitly,
  // so a config-file specVersion survives (default comes from config)
  if (program.getOptionValueSource('specVersion') === 'cli') {
    overrides.specVersion = options.specVersion;
  }
  if (program.getOptionValueSource('discoverySpecVersion') === 'cli') {
    overrides.discoverySpecVersion = options.discoverySpecVersion;
  }
  if (program.getOptionValueSource('profile') === 'cli') {
    overrides.profile = options.profile;
  }

  // Resolve effective config (explicit path or discovery + overrides)
  if (offline || options.policy !== undefined) checkLockedFlags();
  const operatorPolicy = await readOperatorPolicy(options.policy);
  if (options.snapshot !== undefined) {
    let base: SnapshotConfig | undefined;
    if (options.config !== undefined) {
      const ext = extname(options.config).toLowerCase();
      if (!['.json', '.yaml', '.yml'].includes(ext))
        throw new Error('Invalid snapshot configuration');
      const text = await readBounded(options.config);
      base = validateRequestConfig(
        ext === '.json' ? parseJson(text) : parseYaml(text)
      );
    }
    const job = prepareSnapshot(
      await readBounded(options.snapshot),
      { config: overrides, operatorPolicy },
      base
    );
    if (options.report) {
      const report = await reportFor(job);
      console.log(JSON.stringify(report));
      if (options.ci && !(report.decision?.allowed ?? report.valid))
        process.exitCode = 1;
      return;
    }
    return printResult(
      await job.run(),
      { ...getDefaultConfig().output, ...job.config.output },
      options
    );
  }
  const { config } = await resolveConfig(options.config, overrides, {
    operatorPolicy,
  });

  // Handle LLM options: --llm enables analysis on top of any file config
  if (options.llm) {
    config.llm = enableLLM(config.llm, options.llmProvider);
  }

  // Run validation with the fully-resolved config
  const result = file
    ? await validateFile(file, {
        config,
        configPath: options.config,
        operatorPolicy,
      })
    : await validateServer(options.server!, {
        config,
        configPath: options.config,
        operatorPolicy,
        timeout: options.timeout,
      });

  printResult(result, config.output, options);
}

function printResult(
  result: Awaited<ReturnType<typeof validateFile>>,
  settings: OutputConfig,
  options: CLIOptions
) {
  // Format output
  const effectiveFormat = settings.format;
  let output: string;
  switch (effectiveFormat) {
    case 'json':
      output = formatJsonOutput(result);
      break;
    case 'sarif':
      output = formatSarifOutput(result);
      break;
    default:
      output = formatHumanOutput(result, {
        color: settings.color,
        verbose: settings.verbose,
        quiet: options.quiet,
      });
  }

  console.log(output);

  // Exit code. Set rather than call process.exit() so piped output
  // (large JSON/SARIF reports) is fully flushed before the process ends.
  if (options.ci && !(result.policyDecision?.allowed ?? result.valid)) {
    process.exitCode = 1;
  }
}

// Configure the main program
program
  .name('mcp-validate')
  .description(
    'Validate MCP tool definitions for quality, security, and LLM compatibility'
  )
  .version(VERSION)
  // Options after `serve` belong to serve (e.g. `serve -c file`).
  .enablePositionalOptions()
  .argument('[file]', 'Tool definition file to validate (JSON or YAML)')
  .option('--report', 'Emit a portable JSON report for --snapshot')
  .option('--snapshot <file>', 'Verify and validate a snapshot offline')
  .option('-s, --server <url>', 'Validate tools from a live MCP server')
  .addOption(
    new Option('-f, --format <format>', 'Output format')
      .choices(['human', 'json', 'sarif'])
      .default('human')
  )
  .option('-c, --config <path>', 'Path to config file')
  .option('--policy <path>', 'Trusted operator policy JSON')
  .addOption(
    new Option(
      '--spec-version <version>',
      'MCP spec version to validate against'
    ).choices(MCP_SPEC_VERSIONS)
  )
  .addOption(
    new Option(
      '--discovery-spec-version <version>',
      'MCP revision used to discover tools from a live server'
    ).choices(MCP_SPEC_VERSIONS)
  )
  .addOption(
    new Option('--profile <profile>', 'Validation policy profile').choices([
      'compliance',
      'governance',
    ])
  )
  .option(
    '-r, --rule <rule>',
    'Override rule: RULE-ID=on|off|error|warning|suggestion',
    collectRules,
    {}
  )
  .option(
    '--timeout <ms>',
    'Live discovery timeout in ms (modern total, legacy per operation) (default: 30000)',
    parseTimeout
  )
  .option('--llm', 'Enable LLM-assisted analysis')
  .option(
    '--llm-provider <provider>',
    'LLM provider: openai, anthropic, ollama'
  )
  .option('-v, --verbose', 'Verbose output')
  .option('-q, --quiet', 'Only show errors')
  .option('--ci', 'CI mode: exit 1 on blocking errors')
  .option('--no-color', 'Disable colored output')
  .action(async (file: string | undefined, options: CLIOptions) => {
    try {
      await runValidation(file, options);
    } catch (error) {
      if (options.snapshot !== undefined) {
        console.error('Invalid snapshot input, options or policy conflict');
        process.exitCode = 2;
        return;
      }
      console.error(
        chalk.red('Error:'),
        error instanceof Error ? error.message : error
      );
      process.exitCode = 2;
    }
  });

program
  .command('compare')
  .configureOutput({
    writeErr: () => console.error('Invalid report comparison'),
  })
  .exitOverride((error) => process.exit(error.exitCode === 0 ? 0 : 2))
  .description('Compare two portable reports offline')
  .argument('<before>')
  .argument('<after>')
  .action(async (before: string, after: string) => {
    try {
      if (
        Object.keys(program.opts()).some(
          (key) => program.getOptionValueSource(key) === 'cli'
        )
      )
        throw new Error();
      const left = await readBounded(before);
      const right = await readBounded(after);
      console.log(JSON.stringify(compareReports(left, right)));
    } catch {
      console.error('Invalid report input or comparison options');
      process.exitCode = 2;
    }
  });

program
  .command('snapshot')
  .description('Capture raw tools to a new portable JSON file')
  .argument('[file]', 'JSON or YAML catalog')
  .option('--server <source>', 'Trusted HTTP or stdio discovery source')
  .option('--out <path>', 'New snapshot file')
  .option('--spec-version <version>', 'Target MCP revision')
  .option('--discovery-spec-version <version>', 'Discovery MCP revision')
  .option('--timeout <ms>', 'Discovery timeout in milliseconds', parseTimeout)
  .action(
    async (
      file: string | undefined,
      options: {
        server?: string;
        out?: string;
        specVersion?: MCPSpecVersion;
        discoverySpecVersion?: MCPSpecVersion;
        timeout?: number;
      }
    ) => {
      try {
        if (
          !options.out ||
          !!file === !!options.server ||
          (!options.server &&
            (options.discoverySpecVersion !== undefined ||
              options.timeout !== undefined)) ||
          Object.keys(program.opts()).some(
            (key) => program.getOptionValueSource(key) === 'cli'
          )
        )
          throw new Error();
        const snapshot = file
          ? await snapshotFromFile(file, options.specVersion)
          : await snapshotFromServer(options.server!, options);
        await writeSnapshot(options.out, snapshot);
      } catch {
        console.error(
          'Snapshot export failed. Specify one valid source and a new --out path.'
        );
        process.exitCode = 2;
      }
    }
  );

// Add serve subcommand for HTTP service
const serveCommand = program
  .command('serve')
  .description('Start HTTP validation service')
  .option('-p, --port <port>', 'Port to listen on', String(DEFAULT_PORT))
  .option('-h, --host <host>', 'Host to bind to', DEFAULT_HOST)
  .option('-c, --config <path>', 'Path to config file')
  .option('--policy <path>', 'Trusted operator policy JSON')
  .action(
    async (options: {
      port: string;
      host: string;
      config?: string;
      policy?: string;
    }) => {
      const port = /^\d+$/.test(options.port) ? Number(options.port) : NaN;
      if (Number.isNaN(port) || port < 0 || port > 65535) {
        console.error(chalk.red('Error:'), `Invalid port: ${options.port}`);
        process.exitCode = 2;
        return;
      }
      // Resolve and validate the server's config once, at startup, so a bad
      // config fails fast instead of on every request.
      let config: ValidatorConfig;
      let snapshotConfig: SnapshotConfig = {};
      let operatorPolicy: OperatorPolicy | undefined;
      try {
        const parent = program.opts<CLIOptions>();
        if (parent.policy !== undefined || options.policy !== undefined)
          checkLockedFlags();
        operatorPolicy = await readOperatorPolicy(
          options.policy ?? parent.policy
        );
        if (
          operatorPolicy &&
          (parent.config !== undefined ||
            parent.profile !== undefined ||
            parent.specVersion !== undefined ||
            parent.discoverySpecVersion !== undefined ||
            Object.keys(parent.rule).length)
        )
          throw new Error('Use serve --config for locked server settings');
        if (parent.snapshot !== undefined || parent.report)
          throw new Error('Cannot combine --snapshot and serve');
        if (options.config !== undefined && !operatorPolicy) {
          const { layer } = await loadConfigLayer(options.config);
          config = mergeConfig(layer ?? {});
          if (layer) {
            const { llm: _model, ...ordinary } = layer;
            snapshotConfig = ordinary;
          }
        } else {
          ({ config } = await resolveConfig(options.config, undefined, {
            operatorPolicy,
          }));
          if (operatorPolicy) {
            const { llm: _model, ...ordinary } = config;
            snapshotConfig = ordinary;
          }
        }
      } catch (error) {
        console.error(
          chalk.red('Error:'),
          error instanceof Error ? error.message : error
        );
        process.exitCode = 2;
        return;
      }
      const server = startServer({
        port,
        host: options.host,
        snapshotConfig,
        config,
        operatorPolicy,
      });
      server.on('error', (error: Error) => {
        console.error(
          chalk.red('Error:'),
          `Cannot start server: ${error.message}`
        );
        process.exitCode = 2;
      });
    }
  );

trackFlags(program, [
  'snapshot',
  'profile',
  'rule',
  'spec-version',
  'discovery-spec-version',
  'config',
  'policy',
]);
trackFlags(serveCommand, ['config', 'policy']);

// Export the program for testing
export { program };

/**
 * Run the CLI with the given arguments. The `mcp-validate` bin calls this
 * directly, so the CLI works however it is launched (npm/npx shims,
 * symlinks, Windows paths).
 */
export async function run(argv: string[] = process.argv): Promise<void> {
  supplied.length = 0;
  // Commander otherwise uses exit 1 for syntax errors, which means a
  // completed but blocked evaluation in snapshot CI.
  if (
    argv[2] === 'compare' ||
    argv.includes('--report') ||
    argv
      .slice(2)
      .some((arg) => arg === '--snapshot' || arg.startsWith('--snapshot='))
  ) {
    program.configureOutput({
      writeErr: () =>
        console.error(
          argv[2] === 'compare'
            ? 'Invalid report comparison'
            : 'Invalid snapshot command'
        ),
    });
    program.exitOverride((error) => process.exit(error.exitCode === 0 ? 0 : 2));
  }
  await program.parseAsync(argv);
}

// Also run when this file is executed directly (`node dist/cli.js`), but
// not when it is imported (by bin/mcp-validate.js or by tests).
function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isMainModule()) {
  await run();
}
