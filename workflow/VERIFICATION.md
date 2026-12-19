# Verification policy

Use the [requirement register](requirements.json). Add a named requirement before changing a significant behavior. Every entry names a user capability, expected result and a reproducible method. A planned check can be a written procedure. A published result must also identify the revision, inputs, observed outcome and limitations.

## Pull requests

1. Run `npm ci` in a fresh checkout and `npm run check` for lint, format, types, build and coverage. Preserve the configured floors. Record any retries and resource changes.
2. Run `npm run verify:workflow` for register integrity and local references. Run `npm run assess` for the built API, CLI, HTTP, paired controls and historical scenarios. The timing probe depends on host load.
3. For affected logic, run `node verification/mutations.mjs` after building. Require the expected failing case for each mutation. Include security guards and controls. Do not run during a rebuild.
4. For protocol findings, cite the exact target revision and clause and check both sides of the boundary. Exercise each affected interface. Keep policy overrides and observed contract violations separate.
5. Require a rationale and review for changed expectations, scoring thresholds, fixture labels or benchmarks. A separate human or verifier agent must inspect the diff and challenge the evidence. External schemas supplement that review. Label every author-run check.

## Release gates

Verify Node 22.18+ and 24 in CI, package inventory, clean consumer installation, upgrade from v0.2, public types, sample CLI and HTTP results, transport limits, current dependency audits, links, migration guide and rollback. Record platform gaps and outstanding risks. Keep paid evaluations separate from deterministic builds.

Use pass, fail, blocked or unverified for each check. Passing probes support only their sampled cases. Distinguish a reported result from a reviewer's decision to accept the change. See the [release record](releases/0.3.0/release-record.md).

## Discovery and consumer rehearsal

Run `npm run build` then `npm run verify:discovery` on a host that permits loopback HTTP and child processes. Run `node verification/legacy-live.mjs` for a two-page listing, cycle detection and rejection of a malformed legacy schema on each transport. Both scripts use synthetic definitions only.

For 0.5.0, prepare clean source directories for 6759911 (0.2.0), the v0.3.0 and v0.4.0 tags and the candidate. In each, run `npm ci`, `npm run build`, then `npm pack --ignore-scripts`. Keep exactly one matching tarball per directory. From the candidate run `node verification/upgrade.mjs /path/to/baseline /path/to/candidate`. Repeat for each baseline. The harness installs the baseline, candidate and original baseline again in a temporary consumer, checks installed artifact bytes and runs a fixed fixture through the library, CLI and HTTP route. It uses lockfile metadata and removes the consumer on exit.

Run `node verification/policy-version.mjs /path/to/built/v0.3.0` to exercise 16 legacy and versioned scenarios. Each interface must report its own package version before comparing decisions.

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

## Pre-PR verifier gate

Commit the change and task notes, then give a separate verifier the base, reviewed commit, requirements and real artifact. Ask for counterexamples, omitted cases and a verdict. Include the [machine safety rules](PROJECT.md) verbatim. After corrections repeat verification on the resulting revision. Check for leftover workers.

Use one `workflow/releases/<version>/<task>/verification.json` per PR. See the 0.3.0 example in `releases/0.3.0/prepare-validator-release/verification.json`. Record the reviewer, revision, verification method, findings and responses, residual risk and actual approvals. Separate offline, local live and external live results. Use a passed status followed by a colon and space for a successful live run. Label every skip with its reason. Security changes list each mutation and the failing control. Concept changes include a changed Mermaid document. For wording-only Markdown use `{"kind":"wording","reason":"Explain why no procedure changes"}`.

Commit the record last. Run `node scripts/check-review.mjs "$(git rev-parse github/main)" "$(git rev-parse HEAD)"` using the current base ref for your checkout. CI reads the PR commits with full history. A changed implementation after review invalidates the record. CI checks structure and revision coverage. Reviewers verify identity, timing, scope classifications, accuracy and whether a wording exemption is justified. Hosted branch protection must require this check for server-side enforcement.

Automated dependency PRs stay blocked until a maintainer verifies the update and supplies the record. If the bot branch cannot be edited, reproduce that update on a short-lived task branch and review it there. Do not bypass the check.

The existing draft #26 gets a retrospective verifier pass before advancing. No record can retroactively satisfy the pre-PR timing rule for #25 or #26.
