# 0.3.0 · Local candidate

Status — verifying. Base 6759911. Candidate imported at 1a58ebd on branch review/validator-correctness. Earlier changes predate this workflow. No historical approvals were inferred.

## Scope and review

See the [roadmap](../../ROADMAP.md) and [candidate evidence](../../../docs/assessment/ROADMAP.md). Review the public API migration, disabled-check semantics, legacy execution constraints and proposed 8 MiB modern discovery cap. Independent review, hosted CI, audit evidence, platform matrix, real transport limits and upgrade rehearsal are pending. No tag or publication authorized.

## Rollback

Before release, withhold the candidate if policy verdicts drift unexpectedly, the package fails to install or known consumers break. If an issued version proves faulty, recommend pinning the last verified compatible version and prepare a corrective release. Preserve the failing fixture and published history.

## Next action

Verify discovery boundaries on both transports using local fixtures, then compare a v0.2 consumer with the packed candidate. Record results and unresolved decisions here before requesting release approval.
