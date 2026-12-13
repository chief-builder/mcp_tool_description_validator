# Rule record template

Use the exact registry ID followed by a short decision title as the heading. Keep one file per ID. Use one row per distinct finding, including any issue-specific change in authority or severity.

| Authority | Default | Path | Finding |
|---|---|---|---|
| specification, governance or heuristic | original severity | reported field | identifier |

**Decision.** What should an author do? Link the named implementation. For each applicable revision cite the clause and obligation or schema pointer. For local policy or advice explain the rationale, its limits and revision applicability.

**Boundary.** Specify a minimal trigger, a matched control and counts per finding. State exclusions and interactions with sibling rules. Include an ambiguous example that can defeat the interpretation.

**Policy.** Compare governance and compliance. Trace an explicit override and a disabled check through the separate specification and policy results. Preserve the original severity.

**Proof.** Link the runnable case and the task evidence for the reviewed revision. Distinguish observed limitations from intended changes. Require a reviewer to challenge the example before expanding coverage.

See [SCH-002](SCH-002.md), [BP-005](BP-005.md) and [LLM-011](LLM-011.md). The [suite](../../verification/traceable-rules.mjs) checks the file set against the built registry, each heading, ordered rows, required sections, revision labels and public results. Use a unique finding key per row. For LLM-011, name and hint identify distinct messages even when all other fields coincide. Keep the table in this exact format with no other pipe characters. The checker reads one Markdown file per rule plus TEMPLATE.md. For new IDs add explicit [finding contracts](../../verification/finding-contracts.mjs) and [paired inputs](../../verification/rule-inputs.mjs). Review all expected counts and negative controls. Paths show example fields. (tool) means no issue path is emitted. Braced segments identify values supplied by the fixture. Reviewers still check the accuracy of prose and citations.
