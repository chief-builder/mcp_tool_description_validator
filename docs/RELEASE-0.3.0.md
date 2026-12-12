# MCP Tool Description Validator 0.3.0

A team can accept a tool under its policy while still seeing that an MCP requirement failed or an applicable check was skipped. Version 0.3.0 gives each outcome its own field and makes empty catalogs visible to callers.

## Choose what blocks your build

| Scenario | `valid` | `specificationStatus` | `compliant` |
|---|---|---|---|
| All applicable checks pass and policy allows the catalog | true | pass | true |
| Only a team policy error remains | false | pass | true |
| A known specification error is downgraded to a warning and policy otherwise passes | true | fail | false |
| An applicable specification check is disabled and all remaining checks pass | true | incomplete | false |
| The catalog is empty | true | incomplete | false |

A known violation takes precedence over incomplete checks. A pass covers the applicable checks implemented by the validator. It cannot establish runtime behavior or exhaustive protocol conformance.

The CLI flag `--ci` continues to gate on policy. For a pipeline that requires both policy acceptance and a complete specification pass, run the following from a built source checkout, substituting your catalog for the sample.

```sh
node bin/mcp-validate.js examples/polished-tools.json --format json > report.json &&
node -e 'const r = require("./report.json"); if (!r.valid || r.specificationStatus !== "pass") process.exit(1)'
```

## Migrate from 0.2.0

1. **Update report consumers.** Read `specificationStatus` for the reason behind a false `compliant` value. Inspect `skippedSpecificationRules` for disabled checks. Findings can carry `originalSeverity` alongside effective severity. Preserve both when exporting results. SARIF now includes locations for file-backed findings.
2. **Handle empty input.** Both maturity fields are nullable. Display an unscored state and exclude empty catalogs from score averages. A strict TypeScript caller assigning these fields directly to a number or string must add a guard.
3. **Check input and configuration.** Supply one file or one server. Unknown formats, invalid rule settings and malformed inline settings are rejected. Give each tool a unique name before calling the name-keyed `analyzeTools` helper. The main validator tracks duplicate entries by position.
4. **Adjust live discovery.** Both revisions stop at 100 pages or 10,000 aggregate tools and reject repeated cursors. For 2026-07-28, reduce HTTP responses above 8 MiB (previously 10 MiB) and keep each stdio frame within 8 MiB. The default 30-second timeout covers the full modern listing. The legacy SDK still applies its timeout per operation. Reduce page size or increase the time budget as appropriate.
5. **Recheck tool definitions.** For 2025-11-25, use an object root for output schemas and object definitions for direct input and output properties. Replace a direct boolean schema of `true` with `{}` and `false` with `{"not": {}}`. Review execution metadata and task support. Both revisions check icon structure. Deletion descriptions that omit the effect may receive an additional heuristic suggestion.

6. **Check HTTP clients.** The service performs static validation even when its startup configuration enables model analysis. Move optional model requests to the trusted CLI or library. In addition to the default 1 MiB and 1,000-tool limits, the entire JSON body, including metadata, must fit within 64 container levels and 50,000 values counting the root. Excess depth or values return HTTP 400. Split large catalogs or remove unnecessary metadata.

This display helper works with both versions.

```ts
import type { ValidationResult } from 'mcp-tool-description-validator';

export function maturityLabel({ summary }: ValidationResult): string {
  const { maturityScore, maturityLevel } = summary;
  if (maturityScore == null || maturityLevel == null) return 'Unscored';
  return maturityLevel + ' (' + maturityScore + '/100)';
}
```

## Verify a local installation

Use Node.js 22.18 or later. From the 0.3.0 source tree, run the commands below. The standard workflow needs no model credentials or external MCP service.

```sh
npm ci
npm run check
node bin/mcp-validate.js --version
npm run verify:contracts
npm run verify:discovery
```

Expect version `0.3.0`. The discovery checks use local child processes and loopback HTTP. To test a provided tarball in a separate Node project, run `npm install ./mcp-tool-description-validator-0.3.0.tgz` followed by `npx --no-install mcp-validate --version`.

## Rollback

Keep your prior package or source revision and configuration until you verify the new outputs. If the new limits interrupt discovery or a report consumer fails, restore that build and configuration together. The source baseline used for upgrade testing was commit `6759911f0728772223772259a06deb799942c21c`. Rebuild with its own lockfile. Remove any new dependency on `specificationStatus` when reverting. The validator has no persistent database to migrate.
