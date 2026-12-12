# Rule-by-rule evidence

Modern target 2026-07-28, governance profile. Counts show findings for the trigger / control. Authority and severity describe the triggered finding only. Mixed rules may also issue advice. Inspect the [inputs](../../verification/rule-pairs.mjs) and [raw evidence](evidence/candidate-rules.json).

| ID | Probe | Authority | Severity | Baseline | Candidate |
|---|---|---|---|---|---|
| [BP-001](../../src/rules/best-practice/bp-001.ts) | Missing display title | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-002](../../src/rules/best-practice/bp-002.ts) | Missing read hint | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-003](../../src/rules/best-practice/bp-003.ts) | Missing destructive hint | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-004](../../src/rules/best-practice/bp-004.ts) | Missing idempotence hint | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-005](../../src/rules/best-practice/bp-005.ts) | 11 vs 10 parameters | governance | warning | 1 / 0 | 1 / 0 |
| [BP-006](../../src/rules/best-practice/bp-006.ts) | Repeated object | governance | suggestion | 2 / 0 | 2 / 0 |
| [BP-007](../../src/rules/best-practice/bp-007.ts) | Deep vs shallow | governance | warning | 1 / 0 | 1 / 0 |
| [BP-008](../../src/rules/best-practice/bp-008.ts) | Object example | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-009](../../src/rules/best-practice/bp-009.ts) | Absent output schema | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-010](../../src/rules/best-practice/bp-010.ts) | Icon without src | specification | error | 1 / 0 | 1 / 0 |
| [BP-011](../../src/rules/best-practice/bp-011.ts) | Parameterless with extra keys | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-012](../../src/rules/best-practice/bp-012.ts) | Lifetime of shared handle | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-013](../../src/rules/best-practice/bp-013.ts) | Collection without pagination | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-014](../../src/rules/best-practice/bp-014.ts) | Large output control | governance | suggestion | 1 / 0 | 1 / 0 |
| [BP-015](../../src/rules/best-practice/bp-015.ts) | Near-identical descriptions | governance | suggestion | 1 / 0 | 1 / 0 |
| [LLM-001](../../src/rules/llm-compatibility/llm-001.ts) | Empty description | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-002](../../src/rules/llm-compatibility/llm-002.ts) | 19 vs 20 characters | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-003](../../src/rules/llm-compatibility/llm-003.ts) | Purpose verb | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-004](../../src/rules/llm-compatibility/llm-004.ts) | Usage condition | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-005](../../src/rules/llm-compatibility/llm-005.ts) | Example | heuristic | suggestion | 1 / 0 | 1 / 0 |
| [LLM-006](../../src/rules/llm-compatibility/llm-006.ts) | Missing parameter description | heuristic | error | 1 / 0 | 1 / 0 |
| [LLM-007](../../src/rules/llm-compatibility/llm-007.ts) | Short parameter description | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-008](../../src/rules/llm-compatibility/llm-008.ts) | Unqualified data | heuristic | warning | 2 / 0 | 2 / 0 |
| [LLM-009](../../src/rules/llm-compatibility/llm-009.ts) | Constraint documentation | heuristic | suggestion | 1 / 0 | 1 / 0 |
| [LLM-010](../../src/rules/llm-compatibility/llm-010.ts) | Abbreviation expansion | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-011](../../src/rules/llm-compatibility/llm-011.ts) | Undocumented deletion | heuristic | suggestion | 0 / 0 | 1 / 0 |
| [LLM-012](../../src/rules/llm-compatibility/llm-012.ts) | Inconsistent sibling descriptions | heuristic | warning | 1 / 0 | 1 / 0 |
| [LLM-013](../../src/rules/llm-compatibility/llm-013.ts) | Workflow guidance | heuristic | suggestion | 1 / 0 | 1 / 0 |
| [NAM-002](../../src/rules/naming/nam-002.ts) | Whitespace in name | governance | warning | 1 / 0 | 1 / 0 |
| [NAM-003](../../src/rules/naming/nam-003.ts) | Two vs three characters | heuristic | warning | 1 / 0 | 1 / 0 |
| [NAM-004](../../src/rules/naming/nam-004.ts) | Leading digit | heuristic | warning | 1 / 0 | 1 / 0 |
| [NAM-005](../../src/rules/naming/nam-005.ts) | Missing action verb | heuristic | warning | 1 / 0 | 1 / 0 |
| [NAM-006](../../src/rules/naming/nam-006.ts) | Mixed parameter casing | heuristic | warning | 2 / 0 | 2 / 0 |
| [NAM-007](../../src/rules/naming/nam-007.ts) | Duplicate name | governance | warning | 1 / 0 | 1 / 0 |
| [NAM-008](../../src/rules/naming/nam-008.ts) | Ungrouped catalog | heuristic | suggestion | 1 / 0 | 1 / 0 |
| [SCH-001](../../src/rules/schema/sch-001.ts) | Empty name | specification | error | 1 / 0 | 1 / 0 |
| [SCH-002](../../src/rules/schema/sch-002.ts) | Non-string description | specification | error | 1 / 0 | 1 / 0 |
| [SCH-003](../../src/rules/schema/sch-003.ts) | Missing usable input schema | specification | error | 1 / 0 | 1 / 0 |
| [SCH-004](../../src/rules/schema/sch-004.ts) | Invalid property type | specification | error | 1 / 0 | 1 / 0 |
| [SCH-005](../../src/rules/schema/sch-005.ts) | Scalar input root | specification | error | 1 / 0 | 1 / 0 |
| [SCH-006](../../src/rules/schema/sch-006.ts) | Omitted properties | governance | warning | 1 / 0 | 1 / 0 |
| [SCH-007](../../src/rules/schema/sch-007.ts) | Implicit optionality | governance | warning | 1 / 0 | 1 / 0 |
| [SCH-008](../../src/rules/schema/sch-008.ts) | Unknown required key | governance | error | 1 / 0 | 1 / 0 |
| [SCH-009](../../src/rules/schema/sch-009.ts) | Remote reference | specification | error | 1 / 0 | 1 / 0 |
| [SCH-010](../../src/rules/schema/sch-010.ts) | Invalid header token | specification | error | 1 / 0 | 1 / 0 |
| [SCH-011](../../src/rules/schema/sch-011.ts) | Wrong hint type | specification | error | 1 / 0 | 1 / 0 |
| [SEC-001](../../src/rules/security/sec-001.ts) | Unbounded string | governance | error | 1 / 0 | 1 / 0 |
| [SEC-002](../../src/rules/security/sec-002.ts) | Unbounded array | governance | error | 1 / 0 | 1 / 0 |
| [SEC-003](../../src/rules/security/sec-003.ts) | Numeric range | governance | warning | 1 / 0 | 1 / 0 |
| [SEC-004](../../src/rules/security/sec-004.ts) | Path pattern | heuristic | error | 1 / 0 | 1 / 0 |
| [SEC-005](../../src/rules/security/sec-005.ts) | URL format | governance | error | 1 / 0 | 1 / 0 |
| [SEC-006](../../src/rules/security/sec-006.ts) | Unconstrained action | heuristic | warning | 1 / 0 | 1 / 0 |
| [SEC-007](../../src/rules/security/sec-007.ts) | Sensitive parameter name | heuristic | warning | 1 / 0 | 1 / 0 |
| [SEC-008](../../src/rules/security/sec-008.ts) | Sensitive default | governance | error | 1 / 0 | 1 / 0 |
| [SEC-009](../../src/rules/security/sec-009.ts) | Extra keys | governance | suggestion | 1 / 0 | 1 / 0 |
| [SEC-010](../../src/rules/security/sec-010.ts) | Script field without warning | heuristic | warning | 1 / 0 | 1 / 0 |
| [SEC-011](../../src/rules/security/sec-011.ts) | Sensitive header mapping | governance | error | 1 / 0 | 1 / 0 |
