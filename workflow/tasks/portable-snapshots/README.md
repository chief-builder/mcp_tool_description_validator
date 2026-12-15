# v0.5.0 · Portable tool catalogs and comparable reports

December 14, 2026 · Phase 5A candidate · Branch `portable-snapshots` · Base 395b990bb8c1eeb5b3ad1ebd130f31096464905f

## What the user can do

A tool author captures a catalog once, sends the JSON to another team, and both teams can run the same static checks without access to the original server. A CI job can distinguish an input change from a policy change or a different validator version. A researcher can read the catalog without running validation. This implements the [portable workflows milestone](../../../docs/assessment/ROADMAP.md) and keeps [offline task grading](../../ROADMAP.md) in v0.6.0.

**Smallest demonstration.** Export one tool with an unfamiliar extension. Disconnect the source. Import and validate from a different directory. Compare library, CLI and service results. Change the extension only, then change a rule setting only. The first change must be visible in catalog identity, the second in evaluation settings. Neither needs a model, credential, gateway or another repository.

## What v0.4.0 does today

Author observations on the merged build, Node 24.15.0, macOS arm64. Local JSON files in a disposable directory, CLI children with eight-second timeouts and in-process HTTP requests. No external service, network discovery or model. Reproduce after building the base with the procedure below.

1. Read the first entry of [polished-tools.json](../../../examples/polished-tools.json). Test the original, a copy with inputSchema type string, an empty array and two identical entries. Cross the two profiles with both supported MCP revisions.
2. Run the CLI with explicit profile, target, JSON and CI flags outside config discovery. Use the same explicit settings for validateFile, direct validate with synthetic file sources and POST /validate. Disable library discovery. Compare validity, compliance, specification status, skipped checks, complete summary, ordered issues, per-tool name, validity and issues. Check reported profile and revision plus CI exit. All 16 comparisons agreed. This does not establish full report equality.
3. Add an x-lab object to the original tool. Change its revision from 1 to 2. Use a minimal v1 operator lock for both file runs. Both returned catalogDigest `4cd68ed8dd9898533c8f37a99319e6df43c38e239d570ecc2858a606e581b00a`. The file path survived as an absolute source label. The extension survived in source.raw but disappeared from the normalized file tool. HTTP retained it at the tool root.
4. Include top-level snapshotVersion 999 and contentHash "wrong" alongside ordinary tools. The file handler evaluated it and HTTP returned 200. Current catalogs have no snapshot verification contract. Separately, a tool with only a name failed file parsing while HTTP returned 200. Preserve these legacy interfaces and enforce a common shape at new explicit snapshot entry points.

The [existing policy digest](../../../src/core/policy-decision.ts) deliberately projects fields used by the rules. Reusing or changing it would miss extension drift or invalidate existing exceptions. Keep it intact.

## Phase 5A · Portable data first

**SPEC-07 — Versioned interchange.** Publish a JSON Schema, TypeScript types and standalone import and export functions in the installed package. Provide explicit CLI export through `mcp-validate snapshot <file> --out <path>` or `mcp-validate snapshot --server <source> --out <path>`. Use existing discovery transports only. Export only complete listings. An offline consumer needs only JSON. Export the raw catalog before file normalization, preserving unknown tool fields and catalog extensions, order, duplicates and empty catalogs. Preserve JSON values, not formatting or YAML comments. Keep transport wrappers separate. The following vector is fixed for v1.

```json
{
  "snapshotVersion": 1,
  "specVersion": "2026-07-28",
  "provenance": { "kind": "file" },
  "catalog": {
    "tools": [
      {
        "name": "echo",
        "inputSchema": { "type": "object" },
        "x-lab": { "revision": 1 }
      }
    ]
  },
  "contentHash": "9e9d84e39bcbdc38ba2d50101bea3e2a7b4f8c190465bf8e5b851c330ce6661b"
}
```

**SPEC-08 — Detect changes.** Strict envelope with numeric version 1. Accept a supported validation revision, provenance kind file, library or discovery, and require discoverySpecVersion for discovery. Catalog must be an object with a tools array. Each entry must have a string name and non-null, non-array inputSchema object. Let the validator report semantic defects. Use the nested catalog to avoid accidental interpretation as a legacy manifest. Never fall back after a snapshot error.

Compute lowercase SHA-256 over UTF-8 compact JSON using JavaScript JSON.stringify semantics. Reconstruct envelope keys in the displayed order, excluding contentHash. Put kind before discoverySpecVersion. Preserve enumeration order within the catalog, including schema properties. Changing only the example extension revision to 2 yields `27e6d44a411cc0c24dd056d80fb4ed6c6007dc4d68c4752cd9d920c7b9b1d673`. Reject ambiguous or lossy inputs including duplicate JSON keys before object construction, unsafe integers, non-finite numbers, cycles and getters. Document v1 as order-sensitive and test independent vectors. This detects accidental edits. A sender can recompute a hash, so it grants no trust.

## Phase 5B · Equivalent validation

**SPEC-09 — One snapshot reader.** Propose CLI `--snapshot <file>`, library `validateSnapshot` and JSON POST `/validate-snapshot` with a snapshot and optional ordinary config. Keep the existing endpoints and CLI behavior. Check envelope, limits, version and hash before evaluation. Any target explicitly supplied by the caller or locked host must agree with the snapshot. Default to its target otherwise. Never interpret provenance as a transport command. No ambient config discovery, network fetch, model call or tool invocation on import. Existing v0.4 locks and exception expiry continue to use trusted operator inputs and current host time.

**POLICY-13 — Preserve authority and privacy.** Imports cannot select a policy, clock, endpoint, provider, local file, exception or executable. Apply the existing HTTP body cap, depth, value and tool limits to the whole request. Retain 415 for unsupported media, 413 for excess bytes and 400 for invalid input. Reject configuration conflicts before work. CLI returns 2 for invalid input, 1 for blocked CI and 0 for allowed CI. Keep the HTTP status of completed evaluations at 200. For new local snapshot operations propose 8 MiB of UTF-8 JSON, 10,000 tools, 64 container levels and 500,000 values including the root. Bound file bytes before parsing and reject oversized output before writing. These proposed ceilings apply only to the new local format. HTTP retains its smaller existing limits, so cross-interface equivalence applies within the common limits. Explicit export only, no silent overwrite or partial output.

Only include the provenance allowlist. Never copy internal source wrappers, absolute paths, endpoints, shell arguments, authentication context, environment, operator files or model output. Use stable relative labels such as catalog/tools/0 in portable reports. Reject reserved collisions with diagnostics that omit values. Arbitrary descriptions and extensions may themselves contain sensitive content. Require review before sharing and use synthetic data in evidence. No automatic redaction that silently changes tool definitions.

## Phase 5C · Reports and independent verification

**POLICY-14 — Comparable reports.** Add an opt-in versioned JSON report and schema with findings, tool indexes, counts, maturity, severity and provenance, skipped rules, specification status, raw validity and locked decision where applicable. Include snapshot identity, validation target, validator version, profile and normalized effective rule settings. Do not export private reasons, full operator documents or the unredacted legacy result. An applied exception may expire between runs. Surface a changed decision explicitly. Never replay a historical waiver.

Propose `mcp-validate compare <before.json> <after.json>` and a library comparison function. Compare reports by tool position and finding, retaining duplicates. Emit separate differences for catalog or provenance, validator or evaluation settings, findings and gate outcomes. When inputs or settings differ, identify the mismatch before drawing conclusions about behavior. Ignore only documented timing and transport fields. Reject unknown report versions. Keep diff reporting separate from CI admission. No new enforcement threshold or full agent evaluation.

| Verification gate | Positive control | Counterexample and required failure |
|---|---|---|
| SPEC-07 | Round-trip JSON, YAML and two-page listings, including nested extensions and duplicate names | Drop an extension or export a partial listing. The round-trip or no-output assertion fails. |
| SPEC-08 | Pin both independent hashes and accept whitespace-only edits | Alter the extension, revision or order without rehashing. Reject before evaluation. Disable the hash check in a copy and require the test to catch it. |
| SPEC-09 | Repeat the 16 scenarios across all three interfaces in a clean consumer with no source server | Reject malformed shape and conflicting targets consistently. Require zero transport, subprocess and model calls on import. |
| POLICY-13 | Keep unlocked and locked admission equivalent to v0.4.0 for equivalent inputs | Attempt policy injection, absolute path disclosure and each request limit boundary. Weaken each guard independently and require its named failure. |
| POLICY-14 | Compare a relocated report and a second run with unchanged settings | Flip only one severity, duplicate position, policy decision or expiry outcome. Each must produce an attributable difference. |

Before each implementation PR run a clean two-worker check, assessment, package consumer rehearsal, pinned schema comparisons, existing mutations and new isolated controls. Review complete live capture over synthetic loopback HTTP and stdio for both revisions separately from offline import. Obtain independent review of the actual commit and verify hosted checks. [Decision flow](../../../docs/concepts/README.md#portable-snapshots-proposed).

## Rollback and approval

Keep the original catalog and v0.4.0 policy alongside the snapshot. Stop producing snapshots before downgrading. Restore ordinary inputs and the matching reviewed validator and verify the old decision. Never strip an unsupported envelope or automatically remove a required lock. No persistent state or conversion service is required.

Owner authorized Phase 5A on December 14, 2026 at bef9571, including local input limits and explicit capture via the existing discovery transports. Approval excludes 5B, 5C, merge and publication. No change to policy authority or rule semantics. Stop using the new capture command and restore the original catalog for rollback.

## Phase 5A verification

All five original focused tests failed before implementation once the negative cases required a snapshot-specific error. Run `npm run check`, `npm run assess`, `npm run verify:discovery`, `node verification/legacy-live.mjs` and `node verification/mutations.mjs` sequentially. The [built controls](../../../verification/snapshot.mjs) check integrity, malformed inputs, CLI creation and overwrite refusal. [Synthetic peers](../../../verification/snapshot-live.mjs) send two pages with duplicate tool names and distinct extensions or repeat a cursor. Verify both HTTP and stdio on each revision.

Use the [package example](../../../README.md#portable-snapshots) in a clean consumer. Recompute the pinned vectors independently. The legacy SDK provides decoded data. Snapshot capture retains tool fields before SDK schema projection while still checking the SDK contract. Transport envelopes and page metadata are excluded. No original wire bytes are promised. This phase has no HTTP import endpoint or validation action.
