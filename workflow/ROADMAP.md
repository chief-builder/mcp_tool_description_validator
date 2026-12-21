# Release roadmap

Direction — maintain standalone specification validation, configurable governance and an independently usable evaluation lab. Keep the [earlier assessment](../docs/assessment/ROADMAP.md) as historical evidence. This page owns current priorities.

## 0.3.0 · Correctness and reproducibility

| Task | Capability | State | Exit criterion |
|---|---|---|---|
| Adopt shared workflow | All | Merged in #25 | Entry points agree, traceability checks pass and a fresh session can resume |
| Verdicts and empty catalogs | SPEC | Merged in #25 | Review API compatibility and failure precedence |
| Rule and configuration corrections | POLICY | Merged in #25 | Confirm overrides, rule controls and CLI rejection behavior |
| Discovery and request limits | SPEC | Limits and timeout probes passed | Retain both transport checks |
| Test reliability | All | Investigating | Repeated standard runs on identified hosts and CI matrix |
| Package and upgrade | SPEC, POLICY | Candidate package passed | Recheck the final archive before tagging |
| Reconcile workflow | All | Merged in #26 | Verify reviewer evidence, diagrams, live checks and guard mutations |
| Release | SPEC, POLICY | Published on December 12, 2026 | Owner approved, main verified and assets checked |

See the [release record](releases/0.3.0/release-record.md) and [GitHub release](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.3.0).

## 0.4.0 · Traceable rules, versioned policy and exceptions

- Phase 1 · [Rule traceability](tasks/traceable-rules/README.md) merged in [#28](https://github.com/chief-builder/mcp_tool_description_validator/pull/28) at 272eb67. Post-merge checks passed for all 57 records, 108 finding keys and 1,824 API cases.
- Phase 2 · [Versioned policy configuration](tasks/versioned-policy/README.md) merged in [#29](https://github.com/chief-builder/mcp_tool_description_validator/pull/29) at c36601c. Post-merge checks passed for POLICY-06 through POLICY-08.
- Phase 3 · [Policy locks and temporary exceptions](tasks/policy-controls/README.md) merged in [#30](https://github.com/chief-builder/mcp_tool_description_validator/pull/30) at bab2c96. Post-merge checks passed.
- Release · [v0.4.0](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.4.0) published on GitHub December 13, 2026. [Publication evidence](releases/0.4.0/prepare-v040/notes.md) includes the verified tag, upgrade, rollback and archive checksums.

## 0.5.0 · Portable snapshots and reproducible reports

- 5A · [Portable catalogs and integrity](tasks/portable-snapshots/README.md) merged in [#33](https://github.com/chief-builder/mcp_tool_description_validator/pull/33) at bccb088. Post-merge checks passed.
- 5B · [Offline validation](tasks/offline-validation/README.md) merged in [#34](https://github.com/chief-builder/mcp_tool_description_validator/pull/34) at 2a0d2f6. Post-merge checks passed.
- 5C · [Comparable reports and independent consumer verification](tasks/comparable-reports/README.md) merged in [#35](https://github.com/chief-builder/mcp_tool_description_validator/pull/35) at be20197. Post-merge checks passed.
- Release · [v0.5.0](https://github.com/chief-builder/mcp_tool_description_validator/releases/tag/v0.5.0) published on GitHub December 19, 2026 at 3b467f7. [Release verification](releases/0.5.0/prepare-v050/verification.json) and [migration guide](../docs/RELEASE-0.5.0.md).

## 0.6.0 · Offline task replay and deterministic graders

[Proposed scope and acceptance cases](tasks/offline-replay/README.md) · Planning started December 19, 2026. 6A authorized December 20 and in review. 6B and 6C remain proposed.

- 6A · Versioned tasks, recorded actions and an isolated order simulator.
- 6B · Independent checks for choices, arguments, extra calls, duplicate writes, state and unsupported claims.
- 6C · Standalone CLI and library, examples, package verification and a scenario added through data alone.

## Later milestones

- 0.7 — controlled model pilot, subject to protocol and budget approval.
- 0.8 — optional adapters driven by demonstrated demand.
- 0.9 — supported platform matrix, performance and release hardening.
- 1.0 — Chief Builder lab with three standalone walkthroughs, captions and transcripts.

## Debt and open decisions

Track legacy timeout parity, independent rule calibration, platform coverage and stale examples. The 0.3.0 guide covers the HTTP cap, nullable scores and duplicate handling. Require a separate review before making behavioral claims.
