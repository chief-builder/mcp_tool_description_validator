# Engineering workflow

> Every product capability has an intent. Every significant behavior has a requirement. Every requirement has a verification method. Every published claim has evidence.

## Working agreement

This is a solo-maintained TypeScript project in stabilization. Work in focused branches and self-reviewed pull requests. Require green CI before merge. GitHub rules for main require pull requests, Node 22 and 24 checks, links and code scanning. The evidence check is part of the Node 24 job. Maintain the latest release and publish manually. No automatic deployment. A workflow change needs a reason and owner agreement.

Start with the [product](PRODUCT.md), then the [roadmap](ROADMAP.md). Read the selected [playbook](PLAYBOOKS.md) and [verification policy](VERIFICATION.md). Compare current Git state with the task record. Preserve edits already in progress. The current roadmap owns status. Historical assessments and closed task records preserve what was known then.

## From request to release

1. **Shape.** Name the user, decision and capability served. Reject portfolio overlap as the sole reason to add or remove behavior. Record exclusions and the cheapest useful demonstration.
2. **Gather evidence.** Reproduce the current behavior, record revision and source, and distinguish specification language from local preference. Resolve observable questions by testing.
3. **Specify.** Write acceptance criteria with stable IDs, boundary cases, expected results, compatibility and exclusions. Present consequential decisions and a recommendation to the owner. Record actual decisions with dates. Unknown approval stays unknown.
4. **Plan proof before code.** Give every work unit a failing case or baseline and a control. Identify the independent check and evidence location. Use the [task template](templates/task.md) for ordinary work. Split intent, spec, plan and notes under the release task directory for larger work.
5. **Build.** Implement one verifiable unit at a time. Review its diff, check its contract and save a focused commit. Existing commands for specs, architecture, chunks, implementation and review can assist. Keep shared decisions here.
6. **Challenge.** Exercise the built artifact, attempt a counterexample and run required checks. Record failures and limitations. A self-check must be labeled as such. Resolve or explicitly defer findings with rationale.
7. **Land and release.** Review compatibility, documentation, scope and evidence. Mark merged only after landing on main. Record the exact revision, upgrade test, rollback, and release authorization before tagging or publishing. A merged task can precede a release.

Routine fixes use a reproduction, regression test and proof in the pull request. Investigations can end with evidence and a recommendation. Do not create empty documents. Capture recurring mistakes in a test first, then a short instruction or a [decision](decisions/001-shared-workflow.md) if needed.

## Decision rights

Proceed on routine implementation and reversible fixes inside agreed scope. Escalate scope changes, significant behavior, costly architecture, changes to public contracts and disputed expected outcomes before implementing them. Obtain explicit approval before paid experiments, publishing or destructive operations. Treat an approval as limited to the stated decision.

On pause, record the branch, revision, completed units, unresolved findings and one next action. On resume, reconcile that record against Git and fresh checks. Track consequential deferred work in the roadmap.

## Workflow amendments · December 12, 2026

The owner requested alignment with the Gateway lab. These rules apply to every assistant and contributor. They supersede looser steps above. The project remains a solo-maintained TypeScript validator. No Gateway service, cloud account, model key or other checkout is required.

### Before work

- Obtain explicit owner approval of the **plan** before changing a trust boundary. This includes credential handling, model data transfer, untrusted HTTP parsing, discovery transports, subprocess isolation, resource limits and policy enforcement. Identify the risk, rollback and negative control first. Routine tests of existing boundaries can proceed.
- Keep synthetic data and disposable credentials outside tracked evidence. Never record keys, tokens, private prompts or tool payloads. Use the local examples and free tooling first. List security limitations in the README and explain each at its point of use.
- Keep main releasable. Use a short-lived branch from main with the same lowercase, dash-separated name as its task folder. Use numbered decision records and Conventional Commits. Remove merged task branches after checking for unmerged work. Tag the approved main commit. Reserve maintained release branches for hotfixes to older supported lines and port fixes to main. Force pushes, deployment and publication always need owner approval.
- PR #26 was already open on `release/v0.3.0`. Finish this one short-lived preparation task there. Do not tag the branch or use it as a maintenance line. Record the earlier history as it happened.

### Before a pull request

- For code or a changed procedure, a separate verifier agent or independent human must challenge the actual diff and acceptance criteria **before opening the PR**. Give the verifier read-only instructions and the machine safety rules below. Record reviewer identity, reviewed commit, methods, findings, answers, residual risks and next action in the task directory. Self-review, external reference data and green CI alone cannot satisfy this gate. Wording-only edits may record an explicit exemption. Repeat review after substantive changes.
- For each concept introduced or changed, update its GitHub-renderable Mermaid diagram under [docs/concepts](../docs/concepts/README.md) in the same task. A task with no concept change records why.
- For changes to accepted protocol behavior, run the real built client against a live lab peer before closing. Exercise each affected revision and transport. Classify local live, external live, offline and skipped checks separately. Mocked requests alone cannot substantiate a live claim.
- For each added or changed security check, weaken one guard at a time in an isolated copy. Require a named check to fail for the expected reason, restore and verify the clean control. Record the guard, test and outcome. Rerun the full mutation list when its targets, fixtures or constants change.
- Follow [verification and evidence requirements](VERIFICATION.md). Answer all findings and include the task's intended landed status in the PR so the roadmap on main is accurate after merge. Track release publication separately.

### Machine safety for every participant

Never deliberately load the owner's Mac without explicit prior permission. No busy loops, artificial contention, unbounded retries or stress across all cores. Repeat ordinary checks sequentially or use an isolated CPU-limited environment. Prefer foreground runs. Bound every background process with a deadline and an exit and signal cleanup trap or equivalent structured cleanup. Track owned child handles, stop and reap them, surface cleanup errors and verify no workers remain. Never assume zsh splits a list of PIDs. Include these constraints in every delegated brief and check for leftovers when work returns.

### Known pitfalls

- A slow suite once timed out on this Mac. Keep failed output, rerun with bounded workers and retain default timeouts for acceptance. Never manufacture load to reproduce it.
- Inspect the actual exit code before committing. A pipeline ending in `tail` can hide a failed command. Run documented shell commands interactively. On macOS prefer a tool's built-in timeout and explicit cleanup.
- A green workflow can contain skipped jobs. Inspect all checks for the exact head and check the post-merge run separately. A stale built bundle can report the previous version. Exercise the installed package.
- Keep historical examples dated. Link to files and named functions instead of source line numbers. Capture a costly lesson first as a regression test, then here if guidance is still useful.
