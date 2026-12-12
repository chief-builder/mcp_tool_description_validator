# Product decisions

An author should be able to use one capability with local inputs and no other Chief Builder checkout. Shared file formats enable composition. Each capability owns its result and its limitations.

| ID | User and intent | Smallest useful input and result | Status |
|---|---|---|---|
| SPEC | Tool authors need to identify violations of a chosen MCP revision before publishing. | File or tool list → findings and completeness for implemented checks | Implemented, corrections merged in #25 |
| POLICY | Teams need a repeatable decision about acceptable tool quality. | Definitions and optional profile → effective severities, policy verdict and score | Implemented, corrections merged in #25 |
| EVAL | Researchers need to compare agent decisions under controlled conditions. | Catalog, task and recorded actions → independently graded replay | Planned, no behavioral claims |

A CLI, library or service is an interface. Model-generated writing advice is optional and distinct from an observed agent outcome. Live discovery lists tools without executing them. Avoid requiring hosted infrastructure, provider credentials, external repositories or a particular assistant for the offline paths.

For a scope change, name the decision it improves, the independently runnable example, how success is measured and the cost of maintaining it. Keep useful overlap with other labs. Defer optional integrations until a concrete exchange needs them.
