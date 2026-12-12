# Prepare validator release

The owner requested reconciliation on December 12, 2026. Preserve the approved product behavior while applying the Gateway engineering amendments. Base ce3e9de. PR #25 already merged and #26 was already a draft. Neither had an independent pre-PR verifier pass. This task records retrospective review without backdating it.

| Amendment | Validator implementation and proof |
|---|---|
| Prior approval for consequential changes | Require an agreed plan before changing the trust boundaries listed in PROJECT.md. This task changes verification and documentation only. |
| Separate verification | A separate verifier examines the diff, the previous release corrections and evidence. Record findings and dispositions in the companion verification.json. CI compares the reviewed tree with the PR head and tests rejection paths in disposable Git history. |
| Live protocol | Real SDK and modern client on loopback HTTP and stdio. The initial malformed legacy fixture failed in the SDK before rule execution. The revised test requires the SDK error path and separately checks successful pagination and repeated cursors. |
| Mutation proof | A clean copy must pass before and after each change. Relax depth 64 and count 50,000 by one. Allow one extra byte in streamed HTTP and stdio, then one extra catalog tool. Each newly accepted invalid input must trigger its named failure. Retain the three existing policy and identity probes. |
| Concept diagrams | [Decision, discovery and release flows](../../../../docs/concepts/README.md) |
| Machine protection | No deliberate machine load. Use bounded workers, deadlines and cleanup. No paid endpoints or private data. |
| Branch and release | Finish existing PR #26 as an adoption exception. Future tasks use matching task and branch names. Tag only main after approval. |

The new concepts file and README affect the packaged archive. Discard the earlier candidate checksum for publication. Repeat packaging, upgrade, integrity and hosted checks. No v0.4 work or publication is included.

## Independent findings at 5c3eaf4

- Rebuild the archive and replace stale evidence after all packaged edits. Keep the package identity check in the upgrade rehearsal.
- Correct the legacy timeout example and specify the HTTP depth and value limits including root, plus server-side model suppression in the guide, README, contract, architecture and changelog.
- Expand deliberate changes to isolate CLI and library provider keys and URLs separately, HTTP provenance and model suppression, shared deadline and repeated cursor rejection. The offline deadline probe compares request signal identity. Live lab checks exercise the transports separately.
- Require remaining risk and next action in the review record. Automated dependency updates follow the same verifier requirement. The existing draft is a timing exception only.
