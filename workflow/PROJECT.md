# Engineering workflow

> Every product capability has an intent. Every significant behavior has a requirement. Every requirement has a verification method. Every published claim has evidence.

## Working agreement

This is a solo-maintained TypeScript project in stabilization. Work in focused branches and self-reviewed pull requests. Require green CI before merge. Hosted enforcement is unconfirmed. Maintain the latest release and publish manually. No automatic deployment. A workflow change needs a reason and owner agreement.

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
