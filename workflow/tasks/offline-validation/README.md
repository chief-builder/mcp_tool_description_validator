# Phase 5B · Offline validation

Owner directed “5B” on December 15, 2026 after the [portable snapshot plan](../portable-snapshots/README.md#phase-5b--equivalent-validation). Branch `offline-validation` starts at bccb088 after #33. This approval covers the new import boundary and checks. Merge, report comparison and release remain separate decisions.

**SPEC-09.** Validate an exported catalog with no source server. Use one preparation path for JSON text, checked objects and HTTP. Verify before evaluating. Derive the validation revision from the snapshot, preserving order, duplicates and empty catalogs. Reject an explicit target mismatch at any layer, even when a later option agrees. Ignore ambient configuration during import. Preserve ordinary file, discovery and HTTP validation. See the [examples](../../../README.md#validate-offline) and [decision flow](../../../docs/concepts/README.md#portable-snapshots-proposed).

**POLICY-13.** Only the host selects an operator policy and supplies time. Preserve raw validity and the existing policy digest. Admission can change as an exception expires. Reuse local snapshot limits and apply HTTP limits to the entire request before evaluating. Restrict the request to snapshot and optional ordinary config. Never execute provenance or import host paths into source labels. Invalid input diagnostics omit values. A recomputed hash provides no proof of authorship. Tool fields and full results may contain sensitive data.

## Proof and recovery

The four [focused tests](../../../tests/unit/offline-validation.test.ts) failed on the merged baseline. Run `npm run check` with two workers, then `npm run assess`. The [comparison](../../../verification/offline.mjs) checks four catalogs across two targets and two profiles against ordinary file findings, then compares all snapshot results except timestamp and duration. Repeat with an installed package directory as its argument. Check active and expired exceptions, conflicting targets, malformed imports and CLI exits. The [boundary checks](../../../verification/offline-guards.mjs) exercise both sides of the request ceilings. Run `node verification/mutations.mjs` to weaken each named guard in a disposable build and require failure and recovery. Run pinned references and synthetic discovery separately as regression controls.

If import fails, keep the snapshot unchanged. For rollback use the original catalog with the prior validator and the same operator policy. Recheck admission. Never strip the envelope or remove a lock to get a passing result.
