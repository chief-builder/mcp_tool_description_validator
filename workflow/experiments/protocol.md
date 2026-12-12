# Experiment protocol · planned offline evaluation

Hypothesis to test — a description distinguishing customer IDs from order IDs improves correct action or clarification on ambiguous lookups.

1. Version the catalog, simulator, task families and grader. Separate development and held-out tasks. A reviewer freezes expected actions and end states before rewrites.
2. Hold schemas, model settings and outputs fixed. Vary wording within pairs, reset state and counterbalance order. Label visibility simulations.
3. Replay correct, wrong-ID, unnecessary-call, duplicate-write and false-success traces offline. Require correct grades before collecting model outcomes.
4. Record explicit approval and spending ceiling before any paid run. Capture model snapshot, parameters, cost, retries and failures. Exclude secrets and private inputs.
5. Report paired outcomes and uncertainty by task, separately by model and visibility. Retain null results and reproduction instructions. Limit conclusions to measured conditions.

This is a protocol only. No results have been collected. See the [pilot design](../../docs/assessment/ROADMAP.md).
