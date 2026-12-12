# Verification policy

Use the [requirement register](requirements.json). Add a named requirement before changing a significant behavior. Every entry names a user capability, expected result and a reproducible method. A planned check can be a written procedure. A published result must also identify the revision, inputs, observed outcome and limitations.

## Pull requests

1. Run `npm ci` in a fresh checkout and `npm run check` for lint, format, types, build and coverage. Preserve the configured floors. Record any retries and resource changes.
2. Run `npm run verify:workflow` for register integrity and local references. Run `npm run assess` for the built API, CLI, HTTP, paired controls and historical scenarios. The timing probe depends on host load.
3. For affected logic, run `node verification/mutations.mjs` after building. Require the expected failing case for each mutation. The current script covers three selected changes. Do not run during a rebuild.
4. For protocol findings, cite the exact target revision and clause and check both sides of the boundary. Exercise each affected interface. Keep policy overrides and observed contract violations separate.
5. Require a rationale and review for changed expectations, scoring thresholds, fixture labels or benchmarks. Independent review requires a separate reviewer or separately controlled reference. Mark author-run checks honestly.

## Release gates

Verify Node 22.18+ and 24 in CI, package inventory, clean consumer installation, upgrade from v0.2, public types, sample CLI and HTTP results, transport limits, current dependency audits, links, migration guide and rollback. Record platform gaps and outstanding risks. Keep paid evaluations separate from deterministic builds.

Use pass, fail, blocked or unverified for each check. Passing probes support only their sampled cases. Distinguish a reported result from a reviewer's decision to accept the change. See the [release record](releases/0.3.0/release-record.md).

## Discovery and consumer rehearsal

Run `npm run build` then `npm run verify:discovery` on a host that permits loopback HTTP and child processes. The script uses synthetic definitions only.

For the upgrade test, prepare clean source directories for baseline 6759911 and the candidate. In each, run `npm ci`, `npm run build`, then `npm pack --ignore-scripts`. Keep exactly one matching tarball per directory. From the candidate run `node verification/upgrade.mjs /path/to/baseline /path/to/candidate`. The harness installs both in sequence in a temporary consumer, checks installed artifact bytes and runs a fixed fixture through the library, CLI and HTTP route. It uses lockfile metadata and removes the consumer on exit.

## Reference comparison

For SPEC-06, compare selected structural constraints with the upstream MCP Tool definitions. The script verifies both file hashes before relying on their content. It runs locally with no model calls. From the checkout with dependencies installed, run the following in a shell that has GitHub CLI access.

```sh
npm run build
refs=$(mktemp -d)
for rev in 2025-11-25 2026-07-28; do
  gh api "repos/modelcontextprotocol/modelcontextprotocol/contents/schema/$rev/schema.json?ref=f440e1ea5997b8d47a736435652f99ccb7b5eeed" \
    -H 'Accept: application/vnd.github.raw+json' > "$refs/ref-$rev.json"
done
node verification/reference.mjs "$refs"
```

Treat the result as evidence for the selected fields only. The upstream shape check cannot certify prose requirements, transport behavior or policy. Review upstream changes before replacing the hashes.
