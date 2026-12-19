# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/) (pre-1.0: minor versions may
contain breaking changes).

## Unreleased

## 0.5.0

See the [installation, migration and rollback guide](docs/RELEASE-0.5.0.md).

- Generate opt-in v1 [comparable reports](README.md#comparable-reports) and compare them offline. Separate input and settings changes from findings and admission outcomes.

- Validate portable snapshots offline with `--snapshot`, `validateSnapshot` or `POST /validate-snapshot`. All three check integrity and target compatibility before applying rules and current operator policy.

- Capture JSON, YAML and complete MCP listings as [portable snapshots](README.md#portable-snapshots). Version 1 includes raw extensions, limited provenance, an integrity hash and a packaged schema. Existing validator reports and policy digests are unchanged.

## 0.4.0

See the [migration and rollback guide](docs/RELEASE-0.4.0.md). This release targets the same two MCP revisions as 0.3.0.

- Document all 57 rules and exercise 108 distinct finding keys across 1,824 API checks. These examples cover selected behavior and cannot certify full specification compliance.

- Add opt-in [operator locks](README.md#operator-policy) and expiring [exceptions](README.md#temporary-exceptions). Locked CI uses a separate decision while preserving all measured findings. HTTP rejects operator settings supplied at the request root. Unknown rule keys including `__proto__` are rejected.

- Accept optional numeric `policyVersion: 1` on files, library settings and HTTP configuration. Existing unversioned inputs retain their behavior. Unsupported markers fail before evaluation, including at server startup for host settings. See the [migration and rollback instructions](README.md#configuration).

## [0.3.0](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.3.0) - 2026-12-12

See the [upgrade guide](docs/RELEASE-0.3.0.md) for the verdict matrix, TypeScript example and rollback steps.

### Compatibility changes

- HTTP validation suppresses server-configured model analysis and rejects requests above 64 container levels or 50,000 JSON values, counting the root.

- Enforce the 2025-11-25 object requirement for top-level property schemas.
  Existing definitions using booleans can use the [legacy equivalents](docs/RULES.md).

- Check `specificationStatus` for pass, fail or incomplete. Policy overrides can
  change `valid`. A skipped applicable specification check prevents a pass.
- Empty catalogs have null maturity score and level. The name-keyed analysis
  helper rejects duplicate names. Invalid inline settings and ambiguous CLI
  inputs now fail early.

### Corrections and verification

- Added regression checks, paired rule fixtures, external schema comparisons, discovery boundary tests and a packaged upgrade rehearsal.
- Updated the dependency lock and scoped development overrides for the filesystem sample and build tooling.
- Correct icon, legacy schema, duplicate and deletion checks. Preserve SARIF
  file locations and derive HTTP validation facts from the submitted tools.
- Limit discovery to 10,000 tools and reject cursor cycles. Modern discovery
  uses a total timeout and 8 MiB per HTTP response or stdio frame. The previous
  HTTP cap was 10 MiB. See the [migration notes](docs/RELEASE-0.3.0.md).

## 0.2.0 - 2026-10-02

Hardening release. See [AUDIT.md](AUDIT.md) for the findings that motivated it.

### Breaking

- The package is renamed from `mcp-tool-validator` to
  `mcp-tool-description-validator`. The old npm name belongs to an unrelated
  package, so the previous install instructions installed third-party code.
  The CLI command is still `mcp-validate`.
- Node.js 22.18 or later is required (Node 20 is end-of-life). `.nvmrc` pins
  Node 24.
- Config files, HTTP requests and `--rule` reject unknown rule IDs, and
  `--rule` rejects invalid settings. Previously both were silently ignored.
- `POST /validate` rejects an `llm` section in the request config, requires
  `Content-Type: application/json`, limits bodies to 1 MiB and 1000 tools,
  sends no CORS headers, and no longer reads a config file from the working
  directory on each request (use `serve -c <path>`).
- With the 2026-07-28 revision, live stdio servers receive a minimal
  environment (`HOME`, `LOGNAME`, `PATH`, `SHELL`, `TERM`, `USER`) instead of
  the caller's full environment, matching the 2025-11-25 path.
- `metadata.configUsed` is relative to the working directory.

### Security

- HTTP service: a request could set `llm.baseUrl` and make the server send
  its own provider API key to any host. Combined with allow-all CORS, any web
  page could trigger this against a local instance. Both are fixed.
- Live discovery: pagination is capped at 100 pages, HTTP responses at
  10 MiB, and redirects are refused. Server output quoted in error messages
  is truncated.
- Human-readable output replaces terminal control characters in untrusted
  tool names, messages and LLM text.
- Dependency advisories are resolved: no high or critical findings remain in
  `npm audit`. The deprecated `@modelcontextprotocol/server-github` dev
  dependency is removed.

### Fixed

- The CLI did nothing when launched through `node_modules/.bin`
  (npm/npx shims) or a Windows path.
- Large JSON/SARIF output could be cut off when the CLI exited with `--ci`.
- Legacy (2025-11-25) discovery returned only the first page of tools.
- `--llm-provider openai` (or a config naming only a provider) kept the
  Anthropic default model.
- BP-007 overflowed the stack on long `oneOf`/`anyOf`/`allOf` chains.
- `POST /validate` returned 500 for malformed JSON and for non-object tool
  entries; it now returns 400.
- `serve` reported "listening" before binding and ignored bind errors.
- `serve -c <path>` was captured by the top-level `-c` option.
- The SARIF `$schema` URL and the SCH-009 documentation anchor were broken
  links.
- `npm run analyze:servers` used discovery the reference servers do not
  support and wrote absolute local paths into reports.

### Added

- `--timeout <ms>` and the `timeout` option of `validateServer()` for live
  discovery.
- The `discoverConfig` option of `validate()`, and `createApp()` options for
  config, limits and a structured logger.
- `serve -c <path>`; JSON-lines request logging without bodies or headers.
- ESLint, Prettier, coverage thresholds, a lychee link check, Dependabot,
  and a CI matrix on Node 22 and 24 with SHA-pinned actions. Code scanning
  is left to GitHub's CodeQL default setup.
- LICENSE, SECURITY.md, CONTRIBUTING.md, `.editorconfig`, issue and PR
  templates.
- Committed evidence for the Google Drive case study re-run on 2026-10-02.

### Changed

- Dependencies upgraded: Commander 15, Cosmiconfig 10, chalk 6, Vitest 5,
  TypeScript 6.0, MCP SDK 1.31, and current patch releases of hono, zod,
  ajv, yaml and the AI SDK.
- `--quiet` is implemented in the reporter instead of by filtering rendered
  text.
- Supported MCP revisions and LLM defaults are each defined in one place, and
  the default rule set is derived from the rule registry.
- The documentation is corrected throughout; see the pull request for the
  full list of claims that changed.

### Removed

- Unused helpers: `getAllRuleIds`, `isRuleRegistered`, `getRuleById`,
  `loadRuleModule`, `getEffectiveSeverity`, `isRuleEnabled`,
  `getRuleSeverity`, `hasToken`, and the `SCH_xxx` named exports. None were
  part of the public entry point.
- Claude Code commands that depended on the removed beads issue tracker.

## 0.1.0 - 2026-08-09

Initial development version: 57 rules, CLI, library, HTTP service, live
discovery for MCP 2025-11-25 and 2026-07-28, and human, JSON and SARIF
reports. It was never published to npm.

