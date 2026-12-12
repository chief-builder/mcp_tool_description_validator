# 0.3.0 · Development candidate

Status — verifying. Base 6759911. Candidate imported at 1a58ebd on branch review/validator-correctness. Earlier changes predate this workflow. No historical approvals were inferred.

## Scope and review

See the [roadmap](../../ROADMAP.md) and [candidate evidence](../../../docs/assessment/ROADMAP.md). Review the public API migration, disabled-check semantics, legacy execution constraints and proposed 8 MiB modern discovery cap. Independent review, hosted checks, development dependency remediation and platform coverage remain release gates. No tag or publication authorized.

## Rollback

Before release, withhold the candidate if policy verdicts drift unexpectedly, the package fails to install or known consumers break. If an issued version proves faulty, recommend pinning the last verified compatible version and prepare a corrective release. Preserve the failing fixture and published history.

## Next action

Review the draft against the evidence below. Resolve the API decisions, legacy timeout behavior and remaining audit findings. Check hosted results at the exact PR head before requesting release approval.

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
