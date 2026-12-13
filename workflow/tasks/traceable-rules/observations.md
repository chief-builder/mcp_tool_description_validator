# LLM-011 · Source observations

The [rule](../../../src/rules/llm-compatibility/llm-011.ts) uses a writing heuristic with default severity suggestion. A deletion warning helps readers anticipate data loss. It gives no evidence of runtime effects. The deletion path has no revision switch and ignores the context argument. Profile selection and overrides require separate public API checks.

Author probe on Node 24.24.0 at the [task baseline](README.md). Run the TypeScript source directly with only the local tokenizer import suffix changed from .js to .ts. Call the default export's check method with name delete_order, each description, annotations.destructiveHint as shown and an empty context. Count returned issues before downstream processing.

| Description | Hint false | Hint true |
|---|---:|---:|
| Order record. | 1 | 2 |
| Permanently deletes an order. Warning: this cannot be undone. | 0 | 0 |
| Does not delete an order. | 0 | 0 |
| Empty string | 0 | 0 |

The name and annotation paths can report separately. The warning expression matches the word delete even under negation. Empty descriptions bypass this check. The [existing record](../../rules/LLM-011.md) identifies negation as an open question. Preserve these observations separately from desired outcomes. Decide whether contradictory language warrants a finding only after checking the built interfaces. No change to expected results is approved.
