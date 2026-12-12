# Release roadmap

Direction — maintain standalone specification validation, configurable governance and an independently usable evaluation lab. Keep the [earlier assessment](../docs/assessment/ROADMAP.md) as historical evidence. This page owns current priorities.

## 0.3.0 · Correctness and reproducibility

| Task | Capability | State | Exit criterion |
|---|---|---|---|
| Adopt shared workflow | All | Review branch | Entry points agree, traceability checks pass and a fresh session can resume |
| Verdicts and empty catalogs | SPEC | Review branch | Review API compatibility and failure precedence |
| Rule and configuration corrections | POLICY | Review branch | Confirm overrides, rule controls and CLI rejection behavior |
| Discovery and request limits | SPEC | Modern limits passed | Review legacy behavior and cleanup after timeouts |
| Test reliability | All | Investigating | Repeated standard runs on identified hosts and CI matrix |
| Package and upgrade | SPEC, POLICY | Runtime sample passed | Check external TypeScript consumers and migration guidance |
| Release | SPEC, POLICY | Waiting | Independent review, audits, platform results, owner approval |

Resume from the [release record](releases/0.3.0/release-record.md). No hosted changes or release are implied by local status.

## Later milestones

- 0.4 — clause-level rule records, versioned policy and exceptions.
- 0.5 — portable snapshots and reproducible CLI, library and HTTP contracts.
- 0.6 — offline task replay and deterministic graders.
- 0.7 — controlled model pilot, subject to protocol and budget approval.
- 0.8 — optional adapters driven by demonstrated demand.
- 0.9 — supported platform matrix, performance and release hardening.
- 1.0 — Chief Builder lab with three standalone walkthroughs, captions and transcripts.

## Debt and open decisions

Track legacy timeout parity, independent rule calibration, platform coverage and stale examples. Resolve the proposed HTTP cap reduction, nullable scores and duplicate-name compatibility before publishing. Require a separate review before making behavioral claims.
