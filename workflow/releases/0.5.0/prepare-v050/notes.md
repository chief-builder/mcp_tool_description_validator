# v0.5.0 release preparation

Owner requested the v0.5.0 release on December 19, 2026. Branch `prepare-v050` starts at be20197 after #33, #34 and #35. Scope is the stable GitHub release with a packaged CLI and library, source ZIP and SHA-256 manifest. No npm publication, runtime changes or dependency updates.

## Acceptance and rollback

- The baseline CLI reported 0.4.0. Reject stale builds and verify 0.5.0 across package metadata, installed CLI, library, HTTP and report settings.
- Reinstall the prior package after each upgrade from 6759911, v0.3.0 and v0.4.0. Check ordinary results and locked behavior where supported. Follow the [migration guide](../../../../docs/RELEASE-0.5.0.md) if rollback is necessary.
- Rehearse snapshots, both schemas, all three offline interfaces, report comparison, strict types, package inventory, pinned references, mutation controls, local discovery and audits. Require independent review and green hosted checks.
- Before tagging, record the exact main commit and verify its tree and rebuilt package against the candidate. Publish only the verified archives. Check downloaded assets against the manifest and tagged source. Track the final publication separately.
