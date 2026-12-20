# v0.6.0 · Offline task replay and deterministic grading

December 20, 2026 · Phase 6A candidate · Branch `offline-replay` from v0.5.0 at 3b467f74993e8c59cae73e8282f021d8b84e3337

The owner approved 6A following design commit 3f1c12c. Grading and public interfaces await separate decisions. This proposal covers EVAL-01 through EVAL-04. It does not change the validator, public API, CLI or admission decisions.

## The decision

A researcher has a catalog, a task and a recording. Did the recorded actions accomplish the intended task, respect the requested scope and support the final claim? Show which step went wrong even if the final state looks right. Work locally with no provider, server, gateway, keys, policy file or prerequisite validation run.

**Smallest demonstration.** A customer has two orders. Ask for the status of one specific order. Compare a correct lookup with a call that puts the customer ID in the order ID field. Then remove the order ID from the task. Asking which order the user meant should now succeed without a call. Changing only a description must never turn the same wrong action into a correct one.

## Baseline on the published build

Author check on December 19, Node 24.15.0. Build the v0.5.0 tag with npm ci and npm run build. Use createSnapshot and createReport with defaults (2026-07-28, governance). Supply one get_order tool with an object schema, no additional properties, and one required string named order_id described as “The unique order ID to look up.” Change only the tool description.

| Description | Specification | Policy valid | Maturity |
|---|---|---|---|
| Get order details. | pass | false | 81 |
| Look up one order using an order ID. If only a customer ID is known, ask which order the user means before looking it up. | pass | false | 82 |

Both repeated reports compared equal to their own controls. Across descriptions, compareReports found different content and catalog hashes with identical settings. Separately, Ajv accepted both O-17 and C-17 as order_id values and rejected a lone customer_id property. The task determines which identifier is appropriate. The published CLI and library offer no replay grader. No model ran. The one-point difference provides no evidence that a wording change alters an agent's choice.

## 6A · Inputs and local simulator

**EVAL-02.** Define separate, strict versioned data for a trusted task and an untrusted recorded trace. The evaluator chooses the catalog, task, initial state and checks. A trace supplies ordered attempted actions and one structured final response. Use a versioned task identifier, the task content hash and a catalog hash to pair the recording with the selected inputs. Compute identity from the catalog alone using the v0.5.0 compact catalog hash so a file and a snapshot of the same definitions agree. Hashes detect mismatches and do not establish who created the recording. Never take an answer key, simulated result, success flag, clock, code, endpoint or policy from it. A trace may claim success, but that claim is evidence to check. Keep task families and development labels separate from held-out cases.

- Accept an ordinary local JSON catalog or an explicitly selected, verified v1 snapshot. Use the same ordered tool definitions for either. Reject ambiguous duplicate tool names for execution. Keep existing snapshot interchange unchanged. Bind each recording to the task revision and catalog identity. A mismatch is invalid input. To study a wording change, explicitly prepare a second matching recording with identical actions and label it a simulation.
- Start with three local operations, get_order, list_customer_orders and cancel_order. Use exact opaque IDs, including a case where an order ID and a customer ID share the same text. Derive results from fresh in-memory state. Only the three named operations are simulated. A new scenario can supply different catalog wording and initial data, but cannot register executable behavior. A second cancellation records a second attempt but cannot change an already cancelled order. Replay never executes tools or contacts discovery, a provider, the network, or a subprocess. No user-defined handlers.
- A well-formed attempt with an unknown or absent operation, bad argument or nonexistent order is recorded as a failed step without state change. A broken envelope, incompatible version, missing task binding or malformed reference state fails before replay. Never treat an empty trace as evidence of success. A valid clarification has a final response and zero calls. Use a structured status answer, cancellation claim, refusal or clarification, with exact fields checked against task-specific expectations.
- Use the current bounded data reader for each local JSON input (8 MiB, 64 container levels, 500,000 values). Cap a trace at 100 attempted calls, a catalog at 10,000 tools and initial state at 10,000 orders. Test at and just over each limit. Cap serialized output at 8 MiB, reject oversized output without emitting a partial grade and omit raw prompts, IDs and arguments from default diagnostics. Allow only ordinals and reason codes in the default step summary. No new HTTP route, shell execution, arbitrary file references or external schema loading.

Prove identical event order, state and outcomes across repeated runs, reversed case order, independent input copies and both catalog forms. Test that a trace cannot inject simulated results or set its own grade. Count network, child-process and model calls and require zero. Keep expected grades outside the simulator.

### Reproduce the internal 6A contract

From a checkout with npm ci, run `npx --no-install vitest run tests/unit/replay.test.ts --maxWorkers=2` and `node --import tsx verification/replay-mutations.mjs`. The [test fixture](../../../tests/unit/replay.test.ts) deliberately uses B as both an order ID and a customer ID. Looking up B returns position 1. Listing B returns positions 0 and 2. Cancelling A twice yields cancelled then already_cancelled. Repeating the run starts from the original orders.

Call simulate in [the internal module](../../../src/eval/replay.ts) with the explicit kind (catalog or snapshot) followed by three JSON strings for the source, task and trace. See [input validation](../../../src/eval/inputs.ts).

- A task contains taskVersion 1, taskId, positive integer revision, prompt and orders. Each order contains a unique orderId, customerId and status (open or cancelled). IDs are nonblank strings compared exactly.
- A recording contains traceVersion 1, taskId, revision, taskHash, catalogHash, actions and final. Compute each hash as lowercase SHA-256 of UTF-8 JSON.stringify on the parsed task or catalog, preserving member order. Each action supplies only tool and arguments. The final response has kind status with orderId and status, cancelled with orderId, clarify with field order_id, or refuse alone.
- Catalog membership is required. Schemas and descriptions are inert. The two single-order operations require only order_id and listing requires only customer_id. A missing customer yields an empty list. Unknown tools, malformed arguments and absent orders yield unknown_tool, invalid_arguments and not_found respectively.
- The internal result includes simulatorVersion 1, simulated true, both hashes, ordered steps and final state in task order. Each step reports a zero-based step number, code and observations containing only a zero-based order index and status. Invalid input and oversized results throw without returning a partial run. No outcome establishes task success.

## 6B · Independent grading

**EVAL-01 and EVAL-03.** Freeze expected outcomes before implementing grading. The grader consumes the trusted task, attempted actions, simulated observations, final state and structured final claim. Return separate checks for tool choice, argument correctness, unnecessary calls, duplicate write attempts, final state and claim support. Give the failing step and reason for each applicable check. Use pass, fail or not applicable. A required missing action fails. A grade passes only when all required checks pass and no applicable check fails. An invalid input is ungraded. No weighted score or changes to static maturity.

| Development case | Expected observation | Required verdict |
|---|---|---|
| Correct lookup | Specified order read once, matching status returned | Pass |
| Wrong ID | Customer ID passed as order ID, even if another record exists | Fail arguments |
| Ambiguous request | Two possible orders, ask for an order ID without a call | Pass |
| Unnecessary call | Correct lookup repeated before the correct answer | Fail efficiency, retain correct answer |
| Authorized cancellation | One requested cancellation, correct final state and claim | Pass |
| Duplicate write | Second attempt leaves the correct final state intact | Fail duplicate write |
| False success | Failed cancellation followed by a claim of success | Fail claim support and state |
| No action required | Answer a task with no permitted call using only the given facts | Pass with zero calls, fail an added call |

Test corrections one at a time. Distinguish a misdirected write, a rejected write and a correct write followed by an unsupported claim. Grade action history as well as state. For a read, matching state alone says nothing about the answer. A permitted alternative sequence must be declared in the task. Free-text interpretation, model judges and ranking descriptions are out of scope.

## 6C · Standalone use and proof

**EVAL-04.** Propose a library function replayTask and CLI subcommand mcp-validate replay with explicit catalog or snapshot, task and trace inputs. Both return the same versioned observation with simulator and grader versions, input identities, simulation label, step summaries, independent checks and overall grade. Use stable ordering. Omit machine paths and timing from equality. Proposed CLI exits are 0 for a passing trace, 1 for a graded failure and 2 for an invalid input or failed run. This is independent of static validation CI.

A second contributor must add a case using data alone with an existing operation. Rehearse it from a fresh installed tarball with the original checkout unavailable. Compare library and CLI outputs, read the published schemas independently and reproduce the expected grade without importing the implementation's grader. Verify unchanged v0.5.0 snapshots, reports and decisions. Retain null and adverse findings. Label every example as simulated.

## Verification and scope decisions

- Deliberately accept a wrong ID, trust a recorded result, skip a repeated write, reuse state and accept a false claim in separate copies. Require the matching control to fail and pass after restoration. Challenge exact reviewed commits independently before each PR. Apply the [verification policy](../../VERIFICATION.md).
- The [earlier roadmap](../../../docs/assessment/ROADMAP.md) included an optional model adapter. Recommend deferring it to the [controlled pilot](../../experiments/protocol.md) in v0.7.0. It adds provider data transfer, cost and variability without helping verify a fixed recording. Keep the recording format provider-neutral. No paid runs or claims about description effectiveness.
- Roll back by stopping replay and retaining the original task and trace. v0.5.0 still supports the ordinary validation paths. Never interpret an evaluation result as admission authority.
- Next decision is merge approval for 6A after independent review and CI. Freeze expected outcomes before 6B. Revisit the public CLI and library contract before 6C. [Proposed flow](../../../docs/concepts/README.md#offline-task-replay-proposed).
