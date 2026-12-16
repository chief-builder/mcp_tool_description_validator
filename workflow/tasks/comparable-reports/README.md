# Phase 5C · Comparable reports

Owner directed Phase 5C on December 15, 2026 under the [existing plan](../portable-snapshots/README.md#phase-5c--reports-and-independent-verification). POLICY-14, branch `comparable-reports`, base 2a0d2f6. Scope is offline reporting and comparison only. No change to admission, discovery, HTTP, publishing or agent evaluation.

## Evidence and acceptance

On the merged build, a synthetic one-tool snapshot with a private extension retained its literal value in the full result. Metadata omitted the snapshot hash. Neither report function existed and compare failed argument parsing. Preserve those full validation results for existing consumers.

1. Project a verified snapshot evaluation into a strict v1 report. Preserve raw validity, specification status, maturity, counts, skipped checks, ordered tool indexes and effective settings. Exclude raw text and operator details. Test synthetic sentinel values and matching locked versus unlocked outcomes.
2. Reuse bounded JSON input. Reject unknown versions, duplicate keys, inconsistent totals and invalid references. Weaken individual checks in disposable builds. Reports are untrusted observations and cannot authorize a run.
3. Compare input, provenance, settings and validator before findings and gate. Repeat from a different directory. Retain duplicate findings and tool positions. Change only an extension, a rule, a revision, an expiry boundary or a finding. Compare CLI and library against independent expectations in a clean package consumer.
4. Rehearse the existing verification gates and review the [decision diagram](../../../docs/concepts/README.md#portable-snapshots-proposed). Require independent review of the committed diff before the PR.

Use ordinary snapshot validation for rollback. Keep the original snapshot and trusted policy. Hashes may correlate inputs and reveal guessable values. They provide no authenticity. Merge and release are separate decisions.
