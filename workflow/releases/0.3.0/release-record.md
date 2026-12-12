# 0.3.0 · Published December 12, 2026

The owner approved the reconciled candidate `576360f` for merge and GitHub publication. [PR #25](https://github.com/chief-builder/mcp_tool_description_validator/pull/25) delivered the functional changes. [PR #26](https://github.com/chief-builder/mcp_tool_description_validator/pull/26) merged the release into main. The annotated [v0.3.0 tag](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.3.0) resolves to `203d6a36586fcb0be8302e43149fcb5bb30afc0f`, with the same Git tree as the approved candidate.

## Publication evidence

- [CI](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49042656504), [code analysis](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49042656075) and [Pages deployment](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49042655371) succeeded after merge.
- GitHub published the stable release at 23:55:39 UTC. Distribution was limited to GitHub. No npm publication occurred.
- All 280 files in the named source ZIP matched the merged tree. The downloaded checksum manifest matched the local copy. Both downloaded archives passed SHA-256 verification, ZIP integrity passed, and the tarball declared 0.3.0.
- Package SHA-256 — `16ed6da02d5e74d1d34bab615e96331859038ffbb9d7ff075aedbd34853ef885`
- Source ZIP SHA-256 — `34f4dde92b503248eed7755f13727c1f028eaf41380c657df0e4d24c730a121a`

## Candidate evidence · December 12, 2026

The [candidate report](package-verification.json) identifies the tested package contents, source, coverage, comparisons, audits and upgrade rehearsal. The [migration guide](../../../docs/RELEASE-0.3.0.md) describes changes to nullability, reporting, discovery limits, duplicate handling and legacy definitions. The earlier development evidence below used 0.2.0 metadata.

- Author-run checks passed on Node 24.15.0. Both dependency audits reported zero findings. Build the project with the committed lockfile to reproduce the development overrides.
- The packed consumer reported 0.3.0 through the CLI, library, health endpoint and HTTP results. Both sample tools passed with score 99 across the upgrade. The empty catalog now returns incomplete and null maturity.
- A separate installation resolved dependencies without the project lockfile. The guide's strict TypeScript helper compiled. Live-provider analysis and exhaustive compatibility across all clients remain unverified.

### Reconciliation before publication

[Task notes](prepare-validator-release/notes.md) cover the earlier timing exception and dispositions. The candidate report supersedes the original package checksum. The changes are documentation, workflow and verification only. The [independent agent review](prepare-validator-release/verification.json) passed after corrections and the mutation rerun.

| Evidence class | Scope and outcome |
|---|---|
| Offline | Clean cached install, lint, formatting, types and build. 1,098 tests with two Vitest workers (including local transport tests), 37 regression cases, 57 rule pairs, 26 acceptance checks, 52 pinned reference comparisons, review gate fixtures and three parsed Mermaid diagrams passed. The installed package upgrade, fresh cached consumer and strict TypeScript example passed. |
| Local live | The built client and running synthetic peers passed 20 modern and six legacy cases across loopback HTTP and stdio. The legacy SDK rejects invalid schema data before validation. |
| Deliberate changes | Each of the 16 named changes in the candidate report caused the expected probe failure in a disposable bundle. The restored controls passed. This includes local live frame, response and aggregate limit tests. The shared deadline probe checks signal identity offline. |
| External | Earlier full and production npm audits passed on the unchanged dependency lock. Public MCP endpoints, paid model calls and load testing were skipped because the scope is local protocol and release verification. The exact hosted results belong to the PR head. |

## Closure

Release complete. The following rollback plan and dated notes preserve the decisions and findings from preparation.

## Rollback

Before release, withhold the candidate if policy verdicts drift unexpectedly, the package fails to install or known consumers break. If an issued version proves faulty, recommend pinning the last verified compatible version and prepare a corrective release. Preserve the failing fixture and published history.

## December 12, 2026 · Verification after workflow adoption

[Local results](local-results.json) refer to e15a64a on macOS with Node 24.15.0. These are author-run checks. The v0.3 candidate still carries package version 0.2.0.

- Standard `npm run check` passed twice, first on 1a58ebd and then on e15a64a in a fresh source tree with 334 packages installed by offline `npm ci` using cached lockfile artifacts. Both runs passed 1,094 tests in 74 files. No timeout or coverage settings changed. Previous timeouts remain unexplained.
- All 37 regression cases, 57 trigger/control pairs, 20 functional checks, six local nonfunctional checks and three targeted mutations passed in the fresh tree. This is sampled evidence.
- The workflow check rejected a missing verification method, a nonexistent reference and a duplicate ID in a disposable copy. The restored register passed.
- A separate consumer installed the packed tarball offline with production dependencies pinned from the project lock. The library returned incomplete and a null score on empty input. The in-process health route returned 200. Both tools in the packaged polished example passed CLI policy and specification checks. Fresh online dependency resolution and an upgrade remain unverified.

## December 12, 2026 · Development branch verification

Source baseline 6759911, dependency revision a09eb2f. Author-run on macOS with Node 24.15.0. Both packages still declare version 0.2.0. No release or independent approval is implied.

- Standard checks passed on the refreshed lockfile with 1,094 tests. The 37 regression checks, 57 rule pairs, 26 acceptance probes and three intentional mutations were rerun.
- [Transport fixtures](../../../verification/discovery.mjs) passed all 20 cases over loopback HTTP and subprocess stdio. Each covered 8 MiB ±1 byte, 100 pages ±1, 10,000 tools ±1 across pages and a cursor cycle. Coverage is limited to the modern revision. Legacy transport parity and cleanup under stalled peers still need review.
- [Consumer rehearsal](../../../verification/upgrade.mjs) installed the packed baseline and then the packed candidate in the same disposable project using lockfile-pinned dependencies. Both yielded two tools, score 99, successful CLI and HTTP 200 on the original polished example. Empty input changed from compliant and 100 to incomplete, noncompliant and unscored. This sample does not establish source compatibility for external TypeScript projects.
- npm reported 10 affected production packages before the lock refresh and zero afterwards. The full audit moved from 23 to four affected packages, one low and three moderate. Review development dependencies before release. No forced upgrades or changes to declared version ranges.

## December 12, 2026 · Review follow-up after 737b0ba

The owner approved the earlier candidate 737b0ba. Later commits need review on their own merits.

- External reference check — 26 selected Tool definitions for each protocol revision. The upstream schema at f440e1ea5997b8d47a736435652f99ccb7b5eeed rejected four legacy inputs accepted by the candidate. All were boolean schemas directly under input or output properties. SCH-011 now rejects these under 2025-11-25. Nested and modern controls still pass. All 52 cases agree after correction. See [reproduction instructions](../../VERIFICATION.md).
- Dependency disposition — development-only overrides for glob and minimatch under the filesystem sample and esbuild under tsup. These exceed the parents’ declared ranges. Remove the overrides when their parents support patched releases. The build and discovery of 14 filesystem tools passed. No filesystem tool was invoked. Full npm audit reported zero affected packages.
- Author-run checks on macOS and Node 24.15.0 passed 1,098 tests, workflow checks for 12 requirements, 37 regression checks, 57 rule pairs, 26 acceptance probes, 20 discovery cases, three targeted mutations and the two-package upgrade rehearsal.
- Prior review evidence at 737b0ba includes six stalled-peer probes. Strict TypeScript callers assigning score and level to non-null variables must guard null. The guarded consumer compiled with both package revisions.

The reference results are externally grounded but limited in scope. Separate reviewer sign-off, hosted checks at the updated head and release authorization remain distinct.
