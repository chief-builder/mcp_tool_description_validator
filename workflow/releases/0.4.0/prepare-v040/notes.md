# 0.4.0 · Published December 13, 2026

The owner approved [PR #31](https://github.com/chief-builder/mcp_tool_description_validator/pull/31) at `fc28165` for merge and GitHub publication. The annotated [v0.4.0 tag](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.4.0) resolves to main commit `ae531877e4926e3be1e4e81e08bf1f155b1facad`, with an identical Git tree. The stable release was published at 14:23:37 UTC. No npm publication occurred.

## Publication evidence

- [CI](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49120847557), [code analysis](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49120846523) and [Pages](https://github.com/chief-builder/mcp_tool_description_validator/actions/runs/49120845454) passed on the merged revision. Node 24 ran the mutation suite.
- The [candidate verification record](verification.json) covers independent review and upgrade and rollback from both 0.2.0 and 0.3.0. The merged package matched the reviewed tarball byte for byte. A fresh consumer confirmed the typed example, CLI, library and HTTP behavior.
- The downloaded manifest matched the original and both downloaded archives passed SHA-256 verification. All 362 ZIP files matched the tagged Git tree and all 40 package files matched the clean build.
- Package SHA-256 — `389ab97f2b9ac32832f7d628dabb9efa1e382ede496218bfe26bac3e02b11130`
- Source ZIP SHA-256 — `ef6d7c7490f4ca66bc9ce09c216fa43a361d16d625a78f283e221848e998e9e2`

## Preparation record

Branch `prepare-v040` from bab2c96 · December 13, 2026

The owner requested preparation and verification. The three implementation PRs are merged. Freeze behavior at #30 and change only release metadata, guidance and verification. Use the [migration and rollback guide](../../../../docs/RELEASE-0.4.0.md) and [verification policy](../../../VERIFICATION.md). No new protocol behavior, credentials, policy enforcement or dependencies.

| Release decision | Required evidence |
|---|---|
| Version consistency | Both package metadata entries, CLI, library, HTTP health and HTTP result agree on 0.4.0. Reject a stale bundle. |
| Upgrade and rollback | Build 6759911, v0.3.0 and candidate separately. Run the upgrade harness with each earlier package and the candidate. Reinstall the baseline, verify ordinary results and retain the empty-catalog distinction. Stop locked work before any downgrade. |
| POLICY-06 through POLICY-12 | Compare 16 unlocked scenarios with 0.3.0. Check reported version against each package before excluding it from comparison. Run locks, exceptions, all mutations and the packaged TypeScript example. |
| Distribution | Inspect tar entries, verify package checksum and test a fresh consumer. Run dependency audits, full checks, links, pinned references, both local discovery rehearsals and independent review. Inspect Node 22 and 24 jobs on the PR and after merge. |

The source archive must be built from approved main after merge so it includes the verification record. Rebuild the tarball there and check it against the candidate. Stop on any unexplained difference. Record authorization and the exact main revision before tagging. GitHub publication and npm distribution are separate decisions.
