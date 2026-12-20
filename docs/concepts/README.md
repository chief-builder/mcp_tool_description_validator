# How the validator makes decisions

## Specification and policy

A tool has an invalid input type. Downgrading the finding can let policy pass. Disabling that check can leave the assessment incomplete. Neither establishes a clean specification pass.

```mermaid
flowchart TD
    A["Catalog and target revision"] --> B["Run applicable checks"]
    B --> C{"Known specification violation?"}
    C -->|Yes| D["Fail"]
    C -->|No| E{"Empty input or incomplete checks?"}
    E -->|Yes| F["Incomplete"]
    E -->|No| G["Pass"]
    B --> H["Apply profile and severity overrides"]
    H --> I{"Effective errors?"}
    I -->|Yes| J["Policy fails"]
    I -->|No| K["Policy passes"]
```

Only a specification pass sets `compliant` to true. Effective errors determine `valid`. Unlocked CI follows that value. Locked CI follows `policyDecision.allowed` after exception matching. Empty catalogs have no maturity score. See the [migration examples](../RELEASE-0.4.0.md).

## Live discovery

The discovery revision determines how tools arrive. The validation revision determines which rules apply. Listing tools never requires invoking one.

```mermaid
flowchart TD
    A{"Discovery revision"} -->|2025-11-25| B["SDK initialization and per-operation timeout"]
    A -->|2026-07-28| C["Total deadline and 8 MiB response or frame cap"]
    B --> D["Request tools/list"]
    C --> D
    D --> E{"Page valid and within limits?"}
    E -->|No| F["Stop and clean up"]
    E -->|Yes| G{"New cursor?"}
    G -->|Yes| D
    G -->|None| H["Validate complete catalog against chosen revision"]
    G -->|Repeated| F
```

Stop after 100 pages or 10,000 tools. An error discards the partial listing. File input bypasses discovery.

## Verification and release

```mermaid
flowchart TD
    A["Define observable outcomes"] --> B["Implement and test"]
    B --> C["Record live, offline and skipped checks"]
    C --> D["Independent verifier challenges the diff"]
    D --> E{"Blocking finding?"}
    E -->|Yes| B
    E -->|No| F["Record answers and open PR"]
    F --> G{"Checks and merge approval?"}
    G -->|No| B
    G -->|Yes| H["Verify merged main"]
    H --> I{"Owner authorizes publication?"}
    I -->|No| J["Hold"]
    I -->|Yes| K["Tag approved main and verify assets"]
```

An independent verifier can be a separate agent or human. CI checks the record and replays tests. The owner decides whether to publish.

## Tracing a finding

A [rule record](../../workflow/rules/TEMPLATE.md) connects the reported field to its authority. For example, a numeric description violates the Tool schema even when a team downgrades the error. Eleven parameters trigger a local warning. A deletion warning depends on the wording the heuristic recognizes.

```mermaid
flowchart TD
    A["Rule ID, field and finding key"] --> R{"Applies to revision?"}
    R -->|No| N["Expect no finding for this key"]
    R -->|Yes| B{"Source of expectation"}
    B -->|Specification| C["Check revision and clause"]
    B -->|Governance| D["Check team threshold"]
    B -->|Heuristic| E["Challenge the wording"]
    C --> F["Compare trigger and control"]
    D --> F
    E --> W["Check for distinct warnings such as name and hint"]
    W --> F
    F --> G["Inspect specification status"]
    F --> H["Inspect effective severity and policy verdict"]
```

## Policy format selection

[Phase 2 design](../../workflow/tasks/versioned-policy/README.md) · Apply the check separately to each configuration source before combining settings.

```mermaid
flowchart TD
    A["Read a configuration layer"] --> B{"policyVersion"}
    B -->|Absent| C["Existing format"]
    B -->|Numeric 1| D["Version 1 format"]
    B -->|Other| E["Reject this source"]
    C --> F{"Allowed fields and values for this source?"}
    D --> F
    F -->|No| E
    F -->|Yes| G{"More layers?"}
    G -->|Yes| A
    G -->|No| H["Apply existing precedence"]
    H --> I["Use the selected MCP revision and profile"]
```

## Locked policy and exceptions

[Phase 3 design](../../workflow/tasks/policy-controls/README.md) · Ordinary configuration cannot activate a lock.

```mermaid
flowchart TD
    A{"Operator selected a lock?"} -->|No| B["Existing validator behavior"]
    A -->|Yes| C{"Valid protected policy and compatible overrides?"}
    C -->|No| D["Reject before evaluation"]
    C -->|Yes| E["Evaluate locked settings"]
    E --> F["Preserve findings, score and specification status"]
    F --> G{"For each error, eligible local finding with exact active match?"}
    G -->|Yes| H["Record applied exception"]
    G -->|No| I["Count blocking error"]
    H --> J["Allow only if zero blocking errors"]
    I --> J
    F -->|No errors| J
```

## Portable snapshots (proposed)

[Milestone plan](../../workflow/tasks/portable-snapshots/README.md) · Capture once and validate offline. The [offline import contract](../../workflow/tasks/offline-validation/README.md) covers evaluation and admission. The [report contract](../../README.md#comparable-reports) keeps comparison independent of admission.

```mermaid
flowchart TD
    A["Local catalog"] --> C["Preserve raw fields and order"]
    B["Complete discovery listing"] --> C
    C --> D["Versioned snapshot and content hash"]
    D --> E{"Supported shape, limits and matching hash?"}
    E -->|No| F["Reject before evaluation"]
    E -->|Yes| G{"Compatible with trusted settings?"}
    H["Local operator policy"] --> G
    G -->|No| F
    G -->|Yes| I["Run static checks offline"]
    I --> M["Findings and raw validity"]
    M --> N["Admission decision"]
    O["Host time and trusted exceptions"] --> N
    N --> J["Optional report v1"]
    J --> K{"Matching input and settings?"}
    L["Checked earlier report"] --> K
    K -->|No| P["Identify changed inputs or settings first"]
    K -->|Yes| Q["Compare findings by tool position"]
    P --> Q
    Q --> R["Show measured changes and decision changes separately"]
```

## Offline task replay (proposed)

[Phase 6 design](../../workflow/tasks/offline-replay/README.md) · Reconstruct effects from recorded attempts. The 6A candidate ends at step outcomes and final state. Dashed arrows show planned grading.

```mermaid
flowchart TD
    A["Trusted task and catalog"] --> C{"Input versions and identities match?"}
    B["Recorded actions and final claim"] --> C
    C -->|No| D["Invalid input, no grade"]
    C -->|Yes| E["Reset synthetic orders"]
    E --> F["Simulate attempts in recorded order"]
    F --> G["Step outcomes and final state"]
    G -.-> H["Grade actions, effects and claim separately"]
    I["Independent expected outcomes"] -.-> H
    B -.->|Final claim| H
    H -.-> J["Simulated grade with reasons"]
```

Two cancellation attempts can produce the intended final state. The simulator records both attempts so the planned grader can flag the duplicate. No real tool is called.
