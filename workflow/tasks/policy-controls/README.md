# Phase 3 · Policy locks and temporary exceptions

v0.4.0 · POLICY-09 through POLICY-12 · branch `policy-controls` · base c36601c6913b498e848a98c638af51f98b5ede82
December 12, 2026 · Owner approved e07ee73 on December 12, 2026 · Implementation candidate

## Decision

A team running the validator in CI or behind HTTP needs to keep its chosen rules in force while allowing a documented, temporary deviation for one reviewed tool. Ship two independently testable increments. First establish an operator-controlled lock. Then add optional exceptions inside that lock. Unlocked use remains the default. No remote policy service, model, account or additional checkout is required.

The [earlier proposals](../traceable-rules/README.md) described operator authority and expiry. This plan resolves three open questions for implementation. Only an explicit host input can create a lock. Bind exceptions to the exact reviewed catalog, tool and rule. Keep the measured result intact and expose a separate decision for the gate. See the [decision diagram](../../../docs/concepts/README.md#locked-policy-and-exceptions).

## Reproduced baseline

Author probe at c36601c on macOS, Node 24.15.0. Build with `npm run build`, import from `./dist/index.js` and run the following in an ES module from the checkout root. This exercises the HTTP handler in process with synthetic data. The scores are fixture observations, not general targets.

```js
import { readFileSync } from 'node:fs';
import { createApp, getDefaultConfig } from './dist/index.js';
const tool = JSON.parse(readFileSync('examples/polished-tools.json')).tools[0];
tool.inputSchema.properties.url = {
  type: 'string',
  description: 'Destination address for the selected support article.',
  maxLength: 512
};
const app = createApp({
  config: { ...getDefaultConfig(), policyVersion: 1 },
  logger: () => {}
});
for (const config of [{}, { rules: { 'SEC-005': false } },
  { profile: 'compliance' }, { lock: true }, { exceptions: [] }]) {
  const response = await app.request('/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tools: [tool], config })
  });
  const r = await response.json();
  console.log(response.status, r.valid, r.specificationStatus,
    r.summary?.maturityScore);
}
```

| Request setting | HTTP | SEC-005 | Policy valid | Specification | Score |
|---|---|---|---|---|---|
| None | 200 | Error | No | Pass | 91 |
| Disable SEC-005 | 200 | Absent | Yes | Pass | 96 |
| Compliance profile | 200 | Warning | Yes | Pass | 94 |
| Request lock or exceptions | 400 | No report | — | — | — |

The current [HTTP overlay](../../../src/service/server.ts) intentionally permits these profile and rule changes. Duplicating the tool produced two SEC-005 errors. Setting its description to number 3 produced both SCH-002 and SEC-005 and failed specification validation. The [rule engine](../../../src/core/rule-engine.ts) also emits governance errors when a rule crashes. Those errors must never qualify for an exception.

## A · Lock the effective settings

### POLICY-09 · Who selects policy

Use a separate, strict operator document. Supplying it activates the lock. A minimal document is `{"policyVersion":1,"lock":true}`. Require both fields exactly. Reject missing or unsupported versions, lock false, unknown fields, malformed content and unreadable files. Optional fields are profile, specVersion, discoverySpecVersion, rules and exceptions. Reuse Phase 2 validation for the shared fields. Exclude output and model settings. No inheritance, executable config, URLs or ambient discovery for this document.

| Interface | Trusted selection | Boundary |
|---|---|---|
| CLI validation and serve | Explicit local JSON path via proposed `--policy <path>` | CI controls the invocation and protects the file. Someone who controls the launcher can omit the flag. |
| Library | Explicit `operatorPolicy` option separate from ordinary config on validate, validateFile and validateServer | Embedding application constructs it and keeps it separate from caller data. |
| HTTP service | Host startup option on createApp or startServer, or serve flag | Validate and copy nested settings once before listening. Restart to change them. No request-supplied authority. |

Reject operator fields in ordinary files, inline config and HTTP config. Reject attempted operator fields at the HTTP body root as well. Never trust tool metadata, source labels, request time or a caller-selected path. Keep existing unlocked behavior for ordinary supported inputs. An explicitly requested lock must never silently fall back to unlocked evaluation.

### POLICY-10 · Which overrides can pass

Resolve the locked profile, validation revision, discovery revision and all rule settings from built-in defaults plus the operator document. Resolve discovery fallback from the locked target. Skip ambient configuration in locked mode. Explicit ordinary files, flags, inline options and HTTP overrides must each be valid and individually compatible before merging. Compare normalized values including on/off aliases. Omission or equal values pass. Reject any conflict, even if a later layer would undo it. Preserve ordinary presentation options, existing local model controls and the HTTP ban on model configuration. A lock does not activate a model.

Reject a bad startup policy before binding. Reject conflicts before live discovery, rule evaluation or model calls. CLI exits 2, library throws or rejects, HTTP request returns 400. Name the conflicting field without echoing secrets, host paths or policy contents. Caller rejection leaves the next request unaffected. No new lock can rewrite protocol findings or turn incomplete assessment into a specification pass.

## B · Accept temporary deviations

### POLICY-11 · Which findings qualify

Use an optional array of records in the protected document. A record requires an operator-chosen unique ID, catalog digest, exact tool name, exact registered rule ID, nonblank reason and a real UTC expiry instant. Illustrative fields below use a placeholder digest that must be replaced.

```json
{
  "policyVersion": 1,
  "lock": true,
  "profile": "governance",
  "specVersion": "2026-07-28",
  "exceptions": [
    {
      "id": "review-42",
      "catalogDigest": "<64 lowercase SHA-256 hex digits>",
      "tool": "search-knowledge-base",
      "rule": "SEC-005",
      "reason": "Migration tracked in review-42",
      "expiresAt": "2027-01-15T00:00:00Z"
    }
  ]
}
```

- Produce the digest locally in the locked report so an operator can review a failing run and copy it. Compute it inside the validator over a versioned UTF-8 JSON representation of the ordered catalog as evaluated, including rule-visible raw schema data and the target revision. Exclude transport labels and paths. Preserve observable property order because some checks are order-sensitive. Publish fixed test vectors before implementation. Reject ambiguous or non-JSON representations when granting exceptions. Never accept a digest assertion from a caller. A digest identifies content and cannot authenticate its origin.
- Require an exact, case-sensitive, unique tool name in that catalog. No glob or regex interpretation. Match all eligible errors for that one tool and rule. A changed or reordered catalog requires re-review. Duplicates, absent names and digest mismatches grant nothing. Reject duplicate IDs, duplicate target tuples, unknown rules and specification-only targets at policy load.
- Decide by individual finding provenance. Only completed governance or heuristic errors can be excepted. Never waive protocol findings, incomplete checks or rule execution failures. Track failures explicitly inside the engine. For mixed [BP-010](../../rules/BP-010.md), an advisory finding may qualify while a structural error remains. A disabled rule produces no match.
- Parse strict UTC timestamps ending in Z, validate calendar dates and reject offsets or invalid dates. Sample the host clock once when deciding the result after evaluation. Apply only while now is strictly earlier than expiry. At expiry and later retain the error as blocking. An expired record does not break service startup. Retain reasons in the protected document. Expose only applied IDs, matching issue references and expiry in shared reports. No reason text or unrelated exception inventory in HTTP responses.

### POLICY-12 · Reporting and automation

Keep `valid`, per-tool validity, issue counts, severities, maturity scores, `compliant` and `specificationStatus` unchanged compared with the identical locked run without exceptions. Add a locked-only `policyDecision` with catalog digest, allowed flag, blocking error count and applied exceptions. The gate passes exactly when no effective error remains unexcepted. Preserve the existing distinction between policy acceptance and specification status. A strict compliance pipeline must also check specification status. Never infer compliance from an exception.

| Synthetic outcome | Existing valid | Locked allowed | Specification | CLI with --ci |
|---|---|---|---|---|
| SEC-005 only, no match | false | false | pass | 1 |
| Same error, active match | false | true | pass | 0 |
| Same error at expiry | false | false | pass | 1 |
| Active match plus SCH-002 error | false | false | fail | 1 |
| Configuration conflict | No report | No decision | No assessment | 2 |

The active match keeps the example score at 91. Show both outcomes prominently in human and quiet output. Preserve SARIF severity and attach exception metadata to affected results. JSON and HTTP share the same decision. Completed HTTP evaluations return 200. Unlocked reports omit the new field and retain existing exit behavior. Document that tools reading raw errors may still fail a build even if the validator gate allows it.

## Proof before implementation

| Unit | Acceptance and negative control | Deliberate mutation in disposable copy |
|---|---|---|
| POLICY-09 | Valid startup versus missing file, invalid marker, ambient policy injection, forged request and changed host object after startup. Check no listener on failure. | Accept a request policy or silently ignore a missing required document. |
| POLICY-10 | Replay baseline overrides locked and unlocked on all interfaces. Check equal aliases, nested rules, revisions, conflicting file masked by a flag, allowed formatting, rejected HTTP model fields and a clean subsequent request. Count zero discovery, evaluation and model calls on conflicts. | Check only the final merged settings or omit the profile check. |
| POLICY-11 | Freeze time at expiry minus 1 ms, exact expiry and plus 1 ms. Change tool name, order, schema, digest, rule and clock source independently. Exercise duplicate tools, malformed dates, two findings under one ID, BP-010, an incomplete check and an engine failure. | Use inclusive expiry, skip digest or uniqueness, or match specification and failure findings by rule ID alone. |
| POLICY-12 | Compare every existing result field against the no-exception control except timing. Check applied IDs and blocking counts, CI exits, empty catalog, redaction and agreement across human, JSON, SARIF and HTTP. | Drop the issue before scoring, leak the reason or drive locked CI from raw validity. |

For each mutation require the named test to fail for the intended reason and the restored control to pass. Run existing versioned and legacy matrices, previously shipped mutation probes, clean install, two-worker check, assessment, workflow integrity, packaged consumer and real local HTTP and stdio peers. Compare unlocked results against c36601c. Record evidence and independent review for each implementation increment before its PR. No paid model, hosted policy service or external live endpoint required.

## Risks, rollback and handoff

The main risks are silent loss of enforcement, stale exceptions, leaked review context and consumers confusing approval with quality. Deploy readers before enabling the lock. Remove an exception and replay the baseline to revoke it. For a lock rollback stop protected jobs or traffic first. Restore the last reviewed binary and matching policy together. If no compatible lock exists, keep protected execution stopped pending an owner decision.

The owner approved both increments, including authority, catalog binding, the separate decision and locked CI behavior. Publication and merge remain separate decisions.

## Verification handoff

Increment A passed independent review at 9de41ba after correcting inherited markers, unknown rule keys and repeated CLI options. The [exception tests](../../../tests/unit/core/exceptions.test.ts) and [built artifact probes](../../../verification/exception-guards.mjs) cover increment B. Use the protected document only with plain JSON values. Reject ambiguous input instead of granting a waiver. The published report contains the digest and matched references only. Test the unlocked matrix against the previous main before landing.


The three initial lock cases failed against c36601c. Run the [focused tests](../../../tests/unit/core/policy-controls.test.ts), [CLI controls](../../../verification/policy-controls.mjs) and [mutation suite](../../../verification/mutations.mjs). Compare unlocked behavior using `node verification/policy-version.mjs /path/to/built/c36601c`. Record each independent review in the final verification record.

Fixed identity vectors before implementation use SHA-256 on UTF-8 bytes without a newline. Preserve catalog and schema property order. Project tool fields in parser order, omit absent optional fields, exclude source labels and include raw outputSchema when it is the rule-visible fallback.

| Serialized input | Digest |
|---|---|
| `["catalog-v1","2026-07-28",[]]` | `3479ade5ff04fc7da136cd3a7ba5ca8b37e1ef4ce9d7f2250d974e59b605ff6b` |
| `["catalog-v1","2026-07-28",[{"name":"echo","inputSchema":{"type":"object"}}]]` | `9b8bd9457ec031d7948f39817280109d7d8997c64f3be7ee0d5df102d63cc147` |
