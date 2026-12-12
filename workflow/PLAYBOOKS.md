# Choosing a playbook

Use one primary route and add the relevant evidence checks. Follow the common opening, approval and closing steps in [PROJECT.md](PROJECT.md).

| Request | Work and stopping point |
|---|---|
| Shape an idea | Identify user and alternatives, test assumptions cheaply, present the smallest useful scope and exclusions for decision. |
| Investigate | Record question, source revision, reproduction and uncertainty. Stop at a supported answer. |
| Fix a bug | Reproduce on the reported interface, isolate cause, capture a failing test, fix, rerun and check sibling paths. |
| Add a feature | Agree intent, contract and negative cases. Plan units, implement and verify each, then replay the full journey. |
| Refactor or upgrade | Pin observable behavior and compare before/after on identical inputs. Route any behavior change through feature review. |
| Plan a release | Prioritize by user impact, dependencies and rollback cost. Record scope, non-goals and gates in the roadmap. |
| Cut a release | Freeze scope, verify the actual package and upgrade, check changelog, state rollback, obtain authorization and record the tag. |
| Hygiene | Reconcile roadmap with Git and evidence, close stale work explicitly, preserve decision history. |
| Setup | Confirm the project profile, inventory existing commands, wire checks, demonstrate a fresh-session handoff. |
| Specification conformance | Pin revision and clause, distinguish required from recommended, add valid and invalid fixtures for each applicable revision. Document unsupported cases. |
| Rule engineering | Use the [rule record](rules/LLM-011.md). Predict trigger and control, test false positives and negatives, compare profile and override effects, document rationale. |
| Experiment | Freeze [the protocol](experiments/protocol.md) and held-out keys before collecting outcomes. Rehearse offline and require a budget decision for paid work. |
| Verification | Independently derive expected outcomes, run the packaged interface and attempt to refute the claim. Report each gap against the [verification policy](VERIFICATION.md). |
| Lab content | Name one learning objective. Capture a real failure, decision and correction on the tagged version. Provide fixture, transcript, captions and replay commands. Label simulations. Verify narration against the evidence. |
