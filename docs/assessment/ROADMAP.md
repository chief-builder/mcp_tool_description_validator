# MCP Tool Description Validator | Decision record and release roadmap

**Chief Builder · December 12, 2026 · Working proposal for v0.3 through v1.0**

The project helps a tool author answer three independently useful questions. Is this definition valid under my chosen MCP revision? Does it meet our team's policies? When an agent sees it among alternatives, does it make the right decision? Preserve all three. A static check can establish a structural error. A model trial can establish what happened under a recorded condition. Neither can certify the behavior of a running server.

## Step 2A · Reconcile the nine product requirements

Compare [historical requirements](https://github.com/chief-builder/mcp-tool-validator-docs/blob/main/assessment/PRDS.html) and [historical scorecard](https://github.com/chief-builder/mcp-tool-validator-docs/blob/main/assessment/SCORECARD.html) with [v0.2 baseline](https://github.com/chief-builder/mcp_tool_description_validator/tree/6759911f0728772223772259a06deb799942c21c). The v0.1 scorecard recorded 20/20 functional checks and 10/12 nonfunctional checks. The new probes reconstruct those acceptance themes against the public API. They do not establish an identical historical benchmark or date a regression.

| PRD | Keep | Candidate change and evidence | Remaining release work |
|---|---|---|---|
| 01 Import and API | JSON, YAML, single, manifest, array, typed library and server inputs | Preserve execution metadata. F01–03 check import and location. Empty input remains policy-valid with no maturity score. | Publish nullable-field migration and test downstream types. |
| 02 Rule engine | 57 IDs, two revisions, profiles, severity overrides and maturity | Preserve original severity and applicable skipped checks. Fix repeated-reference identity, icon structure, legacy schema and execution. F04–07 and regression probes. | Review every normative claim by clause. Show coverage for each revision separately. |
| 03 Configuration | Discovered, file, inline and CLI configuration | Reject invalid inline settings and merge partial model options. F12, F14, F16. | Test provider changes across each configuration source with mock credentials. |
| 04 CLI and CI | Existing commands, policy exit behavior, offline usage | Reject unknown formats, empty rule settings, invalid ports and conflicting inputs. F08, F12–15. | Assert exact exit codes on installed binaries across platforms. |
| 05 Reports | Human, JSON, SARIF and suggestions | Expose assessment status and preserve file locations. F09 and F17. | Validate against SARIF schema and exercise a real CI annotation with a relative path. |
| 06 HTTP | Health, validation, bounded same-origin service | Derive raw facts from submitted definitions. Reject oversized or deeply nested data and remote model options. F10–11, F18–20, N01–05. | Exercise malformed and slow streams under sustained concurrency. |
| 07 Discovery | HTTP and stdio list-only discovery, separate discovery and validation revisions | Stop cursor loops and >10,000 tools, retain 100-page cap. Modern total deadline and 8 MiB per frame or HTTP response. Legacy SDK timeout per operation. | Check real transport boundaries at limit ±1 and cleanup after failure. Resolve legacy deadline parity explicitly. |
| 08 Model feedback | Optional trusted CLI/library enrichment | Filter feedback by type and retain attribution by input position. The exported name-keyed helper rejects duplicates. | Verify partial provider outages, redaction and paid-provider behavior separately. Feedback is advisory. |
| 09 Quality | Build, coverage, dependency checks, performance, portability | Restore repeatable public checks in CI and add regression sensitivity tests. | Require clean install and audits, platform evidence and measured load before broader claims. |

## Step 2B · Rule assessment

See [the 57-row matrix](RULES.md) and [paired inputs](../../verification/rule-pairs.mjs). Every ID receives a targeted trigger and a negative control. The checks use the built API, separate from implementation tests. They are informed by source inspection. One pair per rule cannot measure precision, recall or impact on agent behavior.

The original LLM-011 miss matters because a noun can look like a verb. A delete tool described as “Order record” satisfied the generic side-effect detector. The candidate asks for deletion language on deletion tools. Test negation, quoted operations and multilingual descriptions before relying on it as policy. Two early fixture assumptions were corrected before scoring. SCH-006 needs a nonempty properties control. SEC-009 needs a named parameter on an open root. Parameterless tools exercise BP-011 separately.

## Step 2C · Product contract and scope

- **Specification.** Report pass, fail or incomplete for the implemented applicable checks. A known violation takes precedence over skipped checks. A downgrade can change the policy outcome. It cannot erase an observed specification error. Disabling an applicable specification rule makes an otherwise clean assessment incomplete. A pass covers only the implemented checks.
- **Governance.** Keep the existing 5/2/1 penalties and per-tool averaging available as a policy signal. Report original and effective severity. Show which profile was used. Teams can set a policy gate without a model, gateway or server.
- **Evaluation.** Give a consumer the ability to supply their own catalog and cases without running governance first. Offline replay must work without a key. Actual model calls require explicit selection and a budget. Distinguish recorded, simulated and live evidence.
- **Integration.** Use ordinary tool definitions and versioned JSON files as the minimum interface. A snapshot carries a content hash, revision and provenance. Preserve unknown extension fields. Keep authentication material out of artifacts. Each consumer validates its own inputs. CLI, library and service are interfaces to the same checks.
- **Scope rule.** Accept a feature when it resolves a concrete author decision, can run independently with a fixture and has a measurable acceptance test. Retain overlap when the author needs it locally. An external generator can supply a catalog, a registry can consume a report and a gateway can supply a sanitized trace. Defer hosting registries, enforcing runtime access, generating servers and operating an agent platform. No other repository is required.

### Migration for the proposed v0.3 release

Consumers should branch on `specificationStatus`. The compatibility boolean `compliant` is true only for pass. Use `valid` for the configured policy and existing `--ci` gate. For a strict specification gate require pass explicitly. Empty catalogs return null for both maturity fields. New issue metadata can include `originalSeverity` and `incomplete`. Invalid inline settings and ambiguous CLI input now fail early. The proposed modern HTTP cap falls from 10 MiB to 8 MiB to restore the historical limit. Flag this change in release notes for large catalogs. The modern timeout applies across pages. Prefer smaller pages. No release number has been changed.

## Step 3 · Release sequence and gates

These are proposed milestones. Each row states what must be demonstrable before advancing. Start the lab fixtures alongside policy work once report semantics stabilize.

| Release | User outcome and work | Evidence required to ship |
|---|---|---|
| 0.3 Correctness | As an author I can tell whether a check failed, was skipped or passed. Deliver the candidate fixes, migration guide and bounded discovery. | All public probes, engine tests and targeted mutations pass. Review API changes. Pass clean package, dependency, transport and supported runtime checks. |
| 0.4 Traceable rules | As a reviewer I can explain a finding and adopt my own policy. Publish revision, source clause or rationale, limitations, examples and counterexamples for all 57 IDs. Version policy files, distinguish locked policy from caller overrides, retain the current profiles. | Every active rule has a reviewed record and source. Test all supported revisions, conflicting overrides, exception expiry and a locked-policy bypass attempt using fixture data. |
| 0.5 Portable workflows | As an integrator I can use files, CLI, library or HTTP independently. Add snapshot import/export, stable JSON schema, report comparison and relative file locations. Keep live discovery optional. | A clean consumer installs the packed artifact. The same fixture yields equivalent findings after removing timing and transport metadata. Round-trip extensions and demonstrate a standalone CI gate. |
| 0.6 Offline lab | As a researcher I can replay a known task, change a description and inspect the trace. Implement synthetic order/customer tools, versioned tasks, simulator, deterministic graders and one optional model adapter. | Without keys or internet, replay correct, wrong-ID, unnecessary-call, duplicate-write and false-success traces. A second person can add a scenario with data alone. |
| 0.7 Measured pilot | As a tool author I can compare wording under controlled conditions. Freeze tasks, record costs and publish paired outcomes and failures. | Run the protocol below only after budget approval. Publish raw sanitized traces, scorer version and uncertainty. A null or adverse result is publishable. |
| 0.8 Optional integrations | As a user I can exchange snapshots, findings or traces with existing tools. Prioritize the first requested workflow, ship fixture adapters as examples. | Demonstrate the same result with the external project absent. Skip an adapter if the JSON contract already solves the workflow. |
| 0.9 Hardening | As a maintainer I can reproduce release evidence. Verify supported OS/runtime combinations, bounded resource behavior, upgrade compatibility, dependency health and packaging. | Record clean-install results, package inventory, fresh audits, load profile, latency percentiles, peak memory and cleanup. Publish support limits and rollback instructions. |
| 1.0 Reference lab | As a learner I can follow three independent paths from a clean checkout. Publish accessible docs, versioned examples and short films. | A new user completes each path without another repo. Verify commands, downloadable inputs, transcripts, captions, links and replayed outputs against the release tag. |

### Pilot design

Use 20 development and 20 held-out tasks separated by scenario family. Freeze answer keys before rewrites. Compare original and revised wording for an order lookup where users supply a customer ID. Keep names, schemas, simulator state and model settings fixed. Include cases requiring clarification and no call. Counterbalance order and reset state. Cross 20 held-out tasks × 2 descriptions × 2 visibility modes (full and simulated names-first) × 2 model snapshots × 3 repeats = **480 episodes**. Episodes can require multiple calls.

Grade final state, tool choice, argument correctness, unnecessary calls and false success separately. Track latency, tokens and spend. Publish paired wins, losses, ties and uncertainty clustered by task, split by model and visibility. Count failed runs explicitly. Treat the pilot as exploratory. A separate calibration study would be needed before changing maturity weights based on observed behavior. No paid run is included here.

### Chief Builder teaching plan

Use the gate mark, ink #0C1114, mint #8FD9C8 and amber #F2B15A with IBM Plex Sans and Mono, and restrained Serif titles. Pair color with visible labels. Use the same small order catalog throughout. Capture real terminal output at readable scale, include voiceover, synchronized captions, transcripts and a downloadable starting state.

1. **Can this tool be trusted to pass validation?** (90 seconds). Break an icon, inspect the exact finding, repair it, then disable a check and explain incomplete.
2. **Why did CI fail if the specification passed?** (2 minutes). Switch profiles, compare the same findings and open the SARIF location. Close with a one-command policy gate.
3. **Which description helps an agent choose?** (3 minutes). Replay two order lookups, inspect the wrong ID, show the expected clarification and grade both traces. Clearly label simulation. Add real paired results only after the pilot.

## Step 4 · Verification contract for AI-generated changes

1. **Before implementation**, assign a requirement ID, observable expected result, failure example, control and owner. Record the baseline commit and failing result. A reviewer owns disputed expectations and keeps a separate holdout set outside the implementation prompt.
2. **On every change**, run the actual built package through independent consumers. Compare normalized findings, paths, authority, severity, status and exit codes. Include negative tests. Changes to expected results require a reason and separate review. Never regenerate expected outputs from the implementation under review.
3. **Test the tests.** In a disposable build, deliberately erase original severity, ignore disabled checks and restore identity-based indexing. Require the specific expected failure for each. A crash cannot count as detection. Extend this set to new failure classes as they are fixed.
4. **Before release**, install the packed tarball in a clean consumer, verify CLI and declarations, run the OS matrix, full and production audits and transport limits. Retain results, fixture hashes, tool versions and the exact commit. Record untested dimensions explicitly.
5. **For behavioral claims**, graders must pass a known-good trace and reject plausible incorrect traces. Blind human reviewers to variants, record disagreements and keep model judges advisory until calibrated. A static maturity improvement alone cannot support a behavior claim.

### Reproduce from a source checkout

```sh
npm ci
npm run check
npm run assess
node verification/mutations.mjs
npm pack --dry-run
```

The assessment scripts operate on local inputs. Run mutations after the build, outside concurrent rebuilds. The mutation sites depend on bundled code and fail closed if the bundler changes. The local timing sample is diagnostic. Capture comparable hardware and workloads before treating timing differences as regressions.

## Evidence ledger · local candidate

The 37-case regression suite moved from 27 to 37 passes. Failures addressed policy overrides, missing icon sources, legacy output and execution fields, caller-supplied raw metadata and repeated tool references. The 57 paired rule checks moved from 56 to 57 passes. All three targeted mutations were detected. These suites overlap and must not be added together as a quality percentage.

| Gate | Behavior sampled | Baseline | Candidate |
|---|---|---|---|
| F01 | Single JSON | pass | pass |
| F02 | YAML manifest | pass | pass |
| F03 | Bare array | pass | pass |
| F04 | Rule inventory | pass | pass |
| F05 | Provenance and score range | pass | pass |
| F06 | Profile parity of findings | pass | pass |
| F07 | Disable rule | pass | pass |
| F08 | CI policy failure | pass | pass |
| F09 | Human and JSON output | pass | pass |
| F10 | Health | pass | pass |
| F11 | Validation | pass | pass |
| F12 | Unknown rule | pass | pass |
| F13 | Unknown format | fail | pass |
| F14 | Invalid setting | pass | pass |
| F15 | Conflicting inputs | fail | pass |
| F16 | Inline config | fail | pass |
| F17 | SARIF file | fail | pass |
| F18 | Malformed JSON | pass | pass |
| F19 | Null body | pass | pass |
| F20 | Null tool | pass | pass |
| N01 | Body cap | pass | pass |
| N02 | Tool count | pass | pass |
| N03 | Model options rejected | pass | pass |
| N04 | Depth cap | fail | pass |
| N05 | No wildcard cross-origin access | pass | pass |
| N10 | Warm synthetic 100-tool median ≤25 ms | pass | pass |

N10 candidate median 21.42 ms over five warm samples on macOS with Node v24.15.0. A timing sample depends on host load. N09 current audits, N11 platform matrix, N12 sustained concurrency and real model quality remain unverified. [Baseline](evidence/baseline-regression.json) · [Candidate](evidence/candidate-regression.json) · [Acceptance](evidence/candidate-acceptance.json) · [Mutation results](evidence/mutations.json)

### Build and verification notes

Local macOS, Node 24.15.0, installed dependencies reused. The final standard `npm run check` did not pass. Earlier runs timed out on 15 tests at default concurrency and four CLI tests with two workers. With three workers and a 30-second default test timeout, 1,094 of 1,094 passed across 74 files. All 42 CLI tests passed independently under normal limits. No repository test timeout was increased.

The three-worker coverage run measured 92.40% statements, 86.18% branches, 93.65% functions and 93.09% lines under the repository coverage configuration. CLI subprocess behavior is tested separately. Package inventory was checked via a dry run with scripts disabled. A clean consumer install remains pending.

Final standard run output

```text
Tests  7 failed | 1087 passed (1094)
```
