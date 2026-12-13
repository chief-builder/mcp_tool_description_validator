# Prepare 0.4.0

Branch `prepare-v040` from bab2c96 · December 13, 2026 · Candidate only

The owner requested preparation and verification. The three implementation PRs are merged. Freeze behavior at #30 and change only release metadata, guidance and verification. Use the [migration and rollback guide](../../../../docs/RELEASE-0.4.0.md) and [verification policy](../../../VERIFICATION.md). No new protocol behavior, credentials, policy enforcement or dependencies.

| Release decision | Required evidence |
|---|---|
| Version consistency | Both package metadata entries, CLI, library, HTTP health and HTTP result agree on 0.4.0. Reject a stale bundle. |
| Upgrade and rollback | Build 6759911, v0.3.0 and candidate separately. Run the upgrade harness with each earlier package and the candidate. Reinstall the baseline, verify ordinary results and retain the empty-catalog distinction. Stop locked work before any downgrade. |
| POLICY-06 through POLICY-12 | Compare 16 unlocked scenarios with 0.3.0. Check reported version against each package before excluding it from comparison. Run locks, exceptions, all mutations and the packaged TypeScript example. |
| Distribution | Inspect tar entries, verify package checksum and test a fresh consumer. Run dependency audits, full checks, links, pinned references, both local discovery rehearsals and independent review. Inspect Node 22 and 24 jobs on the PR and after merge. |

The source archive must be built from approved main after merge so it includes the verification record. Rebuild the tarball there and check it against the candidate. Stop on any unexplained difference. Record authorization and the exact main revision before tagging. GitHub publication and npm distribution are separate decisions.
