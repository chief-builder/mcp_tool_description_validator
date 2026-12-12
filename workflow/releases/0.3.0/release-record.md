# 0.3.0 · Local candidate

Status — verifying. Base 6759911. Candidate imported at 1a58ebd on branch review/validator-correctness. Earlier changes predate this workflow. No historical approvals were inferred.

## Scope and review

See the [roadmap](../../ROADMAP.md) and [candidate evidence](../../../docs/assessment/ROADMAP.md). Review the public API migration, disabled-check semantics, legacy execution constraints and proposed 8 MiB modern discovery cap. Independent review, hosted CI, audit evidence, platform matrix, real transport limits and upgrade rehearsal are pending. No tag or publication authorized.

## Rollback

Before release, withhold the candidate if policy verdicts drift unexpectedly, the package fails to install or known consumers break. If an issued version proves faulty, recommend pinning the last verified compatible version and prepare a corrective release. Preserve the failing fixture and published history.

## Next action

Verify discovery boundaries on both transports using local fixtures, then compare a v0.2 consumer with the packed candidate. Record results and unresolved decisions here before requesting release approval.

## December 12, 2026 · Verification after workflow adoption

[Local results](local-results.json) refer to e15a64a on macOS with Node 24.15.0. These are author-run checks. The v0.3 candidate still carries package version 0.2.0.

- Standard `npm run check` passed twice, first on 1a58ebd and then on e15a64a in a fresh source tree with 334 packages installed by offline `npm ci` using cached lockfile artifacts. Both runs passed 1,094 tests in 74 files. No timeout or coverage settings changed. Previous timeouts remain unexplained.
- All 37 regression cases, 57 trigger/control pairs, 20 functional checks, six local nonfunctional checks and three targeted mutations passed in the fresh tree. This is sampled evidence.
- The workflow check rejected a missing verification method, a nonexistent reference and a duplicate ID in a disposable copy. The restored register passed.
- A separate consumer installed the packed tarball offline with production dependencies pinned from the project lock. The library returned incomplete and a null score on empty input. The in-process health route returned 200. Both tools in the packaged polished example passed CLI policy and specification checks. Fresh online dependency resolution and an upgrade remain unverified.
