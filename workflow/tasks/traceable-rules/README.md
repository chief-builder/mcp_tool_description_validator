# 0.4.0 · Traceable rules

December 12, 2026 · SPEC and POLICY · branch `traceable-rules` · base efbb9a5339733aeb6e62d8bfa88095b7510725c9

A tool author needs to distinguish a protocol obligation from a team preference before deciding whether to change a definition. Begin with the existing findings. Preserve profiles, IDs, verdicts and scores. Exclude new rules, replay, model calls and integrations.

## TR-01 · Inventory

Author static check on main. Extract the identifiers from each exported rule array referenced by [the registry](../../../src/rules/index.ts), normalize the imported names to hyphenated IDs and compare sets with the [historical matrix](../../../docs/assessment/RULES.md) and [pair definitions](../../../verification/rule-pairs.mjs). All three sets contain the same 57 IDs. This checks references only. Review individual clauses and rerun the built pairs before claiming coverage.

| Family | Count | Active IDs |
|---|---:|---|
| SCH | 11 | SCH-001, SCH-002, SCH-003, SCH-004, SCH-005, SCH-006, SCH-007, SCH-008, SCH-009, SCH-010, SCH-011 |
| NAM | 7 | NAM-002, NAM-003, NAM-004, NAM-005, NAM-006, NAM-007, NAM-008 |
| SEC | 11 | SEC-001, SEC-002, SEC-003, SEC-004, SEC-005, SEC-006, SEC-007, SEC-008, SEC-009, SEC-010, SEC-011 |
| LLM | 13 | LLM-001, LLM-002, LLM-003, LLM-004, LLM-005, LLM-006, LLM-007, LLM-008, LLM-009, LLM-010, LLM-011, LLM-012, LLM-013 |
| BP | 15 | BP-001, BP-002, BP-003, BP-004, BP-005, BP-006, BP-007, BP-008, BP-009, BP-010, BP-011, BP-012, BP-013, BP-014, BP-015 |

## TR-02 · Record acceptance

For each ID identify each distinct finding, applicable revision and exact normative clause or local rationale, severity, profile and override effects, trigger, control, ambiguity and evidence. Reject duplicate or missing records and stale IDs. Compare the built registry against the records and exercise each pair across supported revisions. Start with the [LLM-011 observations](observations.md). Review mixed-authority rules per finding.

## Proposed policy decisions · owner approval pending

- POL-04. Preserve existing unversioned behavior. For explicit versioned inputs reject unknown versions before evaluation. Compare equivalent legacy and supported files against identical tools.
- POL-05. Only a trusted operator can select a lock. Reject conflicting caller overrides before evaluating. An identical request with permitted overrides in unlocked mode remains the control. Untrusted requests must never supply their own lock or exceptions.
- POL-06. Limit exceptions to an exact tool and policy rule with a reason and UTC expiry. Keep the original finding visible. Never waive protocol violations. Check one instant before expiry, at expiry and after it, plus a different tool. At expiry the exception stops applying.

Risk includes silent policy weakening and disruption to existing callers. Keep enforcement out of this patch. Before implementation register requirements, decide trusted configuration sources for each interface and obtain explicit owner approval. Roll back by restoring the prior validator and matching legacy configuration together. Stop evaluation where a required lock cannot be maintained.

## TR-02 · Original pilot evidence

On December 12, 2026 the author tested the unchanged validator at c56c3a7 on Node 24.24.0. See the [record template](../../rules/TEMPLATE.md) and [decision diagram](../../../docs/concepts/README.md). From the repository root run `npm ci`, `npm run build`, then `node verification/traceable-rules.mjs`. Local synthetic inputs use the public library with configuration discovery disabled. Each case runs under both profiles and both supported revisions.

| Finding | Cases per combination | Total passed | Boundary |
|---|---:|---:|---|
| [SCH-002](../../rules/SCH-002.md) | 7 | 28 | Omission versus non-string, downgrade and disabled check |
| [BP-005](../../rules/BP-005.md) | 5 | 20 | Ten versus eleven bounded, described fields |
| [LLM-011](../../rules/LLM-011.md) | 16 | 64 | Name, hint, both paths and wording ambiguity |

The missing SCH-002 record failed the first inventory check. The first unbounded parameter fixture also triggered SEC-001 and LLM-006. Descriptions and bounds isolate BP-005. All eight [raw counts](observations.md) matched the public results in each combination. The author initially predicted one suggestion for create_order with “Order record.” The broad verb pattern matched record. Preserve that zero as an observed limitation with “Order details.” as the positive trigger. No product expectation changed.

The [offline reference comparison](../../../verification/reference.mjs) checked 26 sampled shapes per pinned revision with zero mismatches. Reproduce with [these inputs](../../VERIFICATION.md). This does not establish full protocol coverage or the usefulness of a heuristic.

## TR-02 · Historical verification after pilot review

The original 112 cases remain the baseline. The follow-up exercises escalation or downgrade and disabling on every positive example, including both LLM-011 warnings together and each in isolation. The [public API check](../../../verification/traceable-rules.mjs) compares exact messages without relying on output order. A wording change needs review because the API has no separate finding codes. The identifiers in the records are local to verification.

Author check on Node 24.24.0 against the unchanged runtime from cf22af4 passed 160 cases (36 SCH-002, 20 BP-005 and 104 LLM-011). Reproduce with `npm run assess` after `npm ci`. The existing contract job runs this check. At this stage the [record checks](../../../verification/record-checks.mjs) required exactly three pilot records.

The old shared row failed the new metadata check before migration. All 22 in-memory counterexamples were rejected for the expected reason. They cover missing and additional records, mismatched headings, duplicate and stale metadata, missing sections or revision labels, stale inventory IDs and substituted or repeated warnings. Reversed warning order passes. The clean records are rechecked after the controls. Structural checks cannot establish the accuracy of prose or cited clauses. Review those separately.

## TR-02 · Full registry on the development branch

The author used the unchanged validator at 19954a5 on Node 24.24.0, Linux. The original three records retain their specialized checks. The [additional matrix](../../../verification/record-matrix.mjs) covers the other 54. Before adding their files the expanded file check failed with Record filenames. The checks now require exact agreement among the built registry, inventory and record set.

| Family | Additional IDs | Additional finding keys | Additional calls |
|---|---:|---:|---:|
| Schema | 10 | 38 | 608 |
| Naming | 7 | 11 | 176 |
| Security | 11 | 12 | 192 |
| Language | 12 | 15 | 240 |
| Best practice | 14 | 28 | 448 |
| Total | 54 | 104 | 1,664 |

Each added key runs a trigger, matched control, severity override and disable case on both revisions under governance and compliance. Together with the original 160 calls this gives 1,824 API cases. Inactive revision cases require zero findings for that ID. SCH-009, SCH-010 and SEC-011 apply only in 2026-07-28. Five SCH-011 paths are legacy-only. BP-010 has both structural and local findings. Multiple findings may arise from a single example.

To reproduce from the repository root, run `npm ci`, `npm run verify:workflow`, `npm run check` and `npm run assess` sequentially. The final command builds the library and runs the historical pairs, acceptance checks and record suite. Run the [reference comparison](../../VERIFICATION.md) separately against its pinned schemas. The 77 rejection controls include one missing-file case per added rule and a changed BP-010 authority.

The [fixed expectations](../../../verification/finding-contracts.mjs) were based on source review and sampled observations. They document current behavior. They are not an independent standards oracle. The first row of each additional rule uses the original pair. Additional rows have keyed [sibling inputs](../../../verification/rule-inputs.mjs). Paths are fixture-specific. Each target checks the original and effective severities, authority, field, multiplicity and completeness. The suite also checks skipped IDs and aggregate verdict consistency. Other IDs can report on the same tool. An inactive or disabled rule does not imply an overall pass.

### Same-field checks

The first review found that the partial BP-009 message contained the shorter text used for the none case. A cross-check reproduced this false pass. Both cases now use exact messages. On each applicable revision the governance trigger is also challenged with alternate keys from the same rule and field. All 102 substitutions must fail with the expected missing finding. These are checks on existing outputs, separate from the 77 corruption controls and the 1,824 API invocations.

## Handoff

Review the committed records and retain findings in the release verification record. Source comments and runtime results disagree on NAM-007. SCH-009 is stricter than the automatic fetching prohibition. LLM-011 has the documented wording limitations. No behavior, transport, security guard or policy enforcement changed. Resolve catalog identity, exception scoring and trusted configuration sources before implementing policy proposals.
