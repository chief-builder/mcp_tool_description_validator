# Phase 2 · Versioned policy configuration

v0.4.0 · POLICY · branch `versioned-policy` · base 272eb67990af70af779e1a897403376c62414e1b
December 12, 2026 · Owner approved the Phase 2 implementation plan on December 12, 2026 · Candidate

## Approved scope

Let a team declare the configuration format it expects without requiring existing users to migrate. Accept the optional **numeric** field `policyVersion` with value `1` wherever validator configuration is accepted. Version 1 describes the existing configuration grammar. It does not freeze the rule catalog, defaults or scores across package releases. Pin the package and MCP revision separately for reproducible runs.

A team can add one line to an existing file and expect identical results.

```yaml
policyVersion: 1
profile: governance
specVersion: '2025-11-25'
rules:
  BP-005: warning
```

The [Phase 1 proposal](../traceable-rules/README.md) called this POL-04. Use POLICY-06 through POLICY-08 in the [register](../../requirements.json) to avoid colliding with existing POLICY-04. See the [decision flow](../../../docs/concepts/README.md#policy-format-selection).

## Baseline witnessed on the merged build

Author checks on Node 24.15.0. Run `npm run build`. In a temporary directory write a JSON file with profile compliance and rule BP-005 set to the string "off". Add each field below in turn. Use the same object with `mergeConfig`, `loadConfig(path)`, `validate([], {config, discoverConfig:false})` and an in-process POST to `createApp().request('/validate', …)` with JSON body containing empty tools and config. Run `node bin/mcp-validate.js examples/polished-tools.json --config PATH --format json` for each file.

| Added field | Library, all three calls | CLI exit | HTTP status |
|---|---|---|---|
| None | Accepted | 0 | 200 |
| policyVersion equal to 1, 2, "1" or null, separately | Unknown key | 2 | 400 |
| version equal to 1 | Unknown key | 2 | 400 |
| llm equal to null | Accepted | 0 | 400 |

Separately supply `{...getDefaultConfig(), policyVersion: 2}` as the JavaScript app base. Construction succeeded and the first empty-tools POST without overrides returned 500. This probes an invalid input outside the current typed contract. The proposed early error applies only to invalid version markers. The request probe used an in-process handler. No live transport, model or external server was exercised.

## Contract

1. **POLICY-06 · Format.** A missing marker takes the existing path. Treat optional JavaScript undefined as omitted. Accept only the parsed number 1. Reject strings, booleans, null, fractions, arrays, objects and other numbers without coercion or fallback. Keep unknown keys, IDs, bad settings and unsupported MCP revisions invalid. Preserve aliases and nullable sections where already allowed. No generic version alias, new CLI switch, extra file, environment variable or dependency.
2. **POLICY-07 · Composition.** Check each supplied layer before combining it. Defaults → explicit file or existing discovery → inline settings or explicit flags. For HTTP use startup base → permitted request overrides. A valid override cannot mask an unsupported base or vice versa. Allow legacy and v1 in either order. Preserve a supplied 1 in resolved configuration, omit the key when every layer omits it. Add optional literal 1 to public configuration and override types. Keep report shapes, findings, original and effective severity, completeness, verdicts, scores and exit semantics unchanged. The marker grants no authority.
3. **POLICY-08 · Failure boundary.** Identify the source, field and supported value in errors without echoing the rejected value or dumping config. Library calls throw or reject according to their existing sync or async contract. CLI and serve exit 2 with no report or listener. Reject an invalid programmatic server base synchronously before serving. Reject an invalid request config with 400 and the existing error envelope. Keep request-side llm forbidden, server analysis suppressed and config discovery off for requests. Never evaluate rules, start discovery or call a model after an invalid version. Existing tool file parsing and HTTP body limits may precede this check.

### Interface ownership

| Entry point | Source and responsibility |
|---|---|
| [Config loader](../../../src/core/config.ts) | Validate the selected file, package property and inline settings individually. Keep default discovery and its opt-out. Discovered files confer no operator privileges. |
| [CLI](../../../src/cli.ts) and [library](../../../src/core/validator.ts) | Preserve explicit flag precedence, repeated resolution and separate discovery revision. Check before live fetch. Keep existing local model settings unchanged. |
| [Service](../../../src/service/server.ts) | Host owns startup settings. Validate the base marker before any request merge. A remote caller can select only the format of its own permitted overrides. Preserve the existing request allowlist plus the marker. |

## Implementation and proof

Start with failing tests against the base and retain the baseline as a separate comparison. Use synthetic tools and inert model stubs. Derive the expected outcomes from the contract before reading candidate output.

| Unit | Required checks and counterexamples |
|---|---|
| POLICY-06 | Exercise JSON, YAML, rc, package property, explicit path, discovery disabled, inline and merge helpers. Test absent, 1, 2, 0, -1, 1.5, "1", true, null, array, object and misspelled keys. Compile a consumer accepting 1 and rejecting 2. Verify legacy results lack the added key. |
| POLICY-07 | Compare base legacy, candidate legacy and candidate v1 on identical passing, failing, disabled-rule and empty catalogs across both profiles and both MCP targets. Compare stable fields exactly, excluding only run timing and fixture location. Check distinct discovery and validation revisions. Exercise partial rule and output overlays, on/off aliases and both mixed-version orders. Check CLI JSON, library and HTTP separately against their own baseline. |
| POLICY-08 | Test invalid file plus valid inline and the reverse. Test invalid app base, invalid request, valid follow-up request, forbidden llm even when null, forbidden lock and exceptions, invalid serve config and a valid startup control. Assert zero calls to spies for evaluation, discovery, model and listener on relevant rejection paths. Assert a sentinel in the invalid value is absent from diagnostics. |
| Guard sensitivity | In isolated copies independently coerce "1", drop the base marker before checking, bypass request marker checks and permit request llm. Each must fail its named boundary case. Restore and rerun each clean control. Rerun the existing mutation suite. |

Add focused unit tests and built-artifact checks under `npm run assess`. Update the configuration guide, migration example, changelog and diagram. Run clean install, `npm run check` with two workers, `npm run verify:workflow`, `npm run assess`, mutation checks and installed consumer comparison. Recheck local discovery with synthetic peers for pre-fetch ordering. No external service is required. Obtain independent review of the committed diff, record findings and dispositions, then check hosted Node 22 and 24 jobs before merge.

## Risk, rollback and stopping point

A permissive parser could silently apply the wrong policy. Older validators reject the new field. Deploy readers first and keep unversioned files and request templates available. For rollback, stop emitting the marker, restore equivalent legacy inputs, verify the same decisions, then restore the previous package. Never strip an unknown version automatically.

Locks, exceptions, catalog identity and exception scoring need a separate Phase 3 decision. No new rules, model integration or protocol changes.

## Candidate handoff

The owner approved the plan at f06fddb, including strict per-source validation, startup refusal and rejection before discovery. Merge and release are separate decisions. The original 14 focused cases failed before implementation. See [unit checks](../../../tests/unit/core/policy-version.test.ts), [built comparisons](../../../verification/policy-version.mjs) and [guard probes](../../../verification/policy-guards.mjs).

For a three-way comparison, build 272eb67 in a separate directory and run `node verification/policy-version.mjs /path/to/that/checkout` from the built candidate. Without the argument the same script in `npm run assess` compares the two candidate formats. Run `node verification/mutations.mjs` to exercise policyString, policyBase, policyRequest and policyLLM with restoration controls. Use two workers and bounded sequential checks. Record the reviewed commit, actual outcomes, limitations and cleanup in the release verification record before the PR.
