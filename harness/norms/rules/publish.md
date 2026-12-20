# Publication and security

> Loaded by the `publish` owner. The scope manifest and tree checks run in `tools/close.mjs`.

**Publication policy.** Checkpoint, handoff and receipts are published at the relevant boundaries (stage closure, before waiting for a human, when ending the session, before changing machine) and may use intermediate commit and push on the unit branch; the rule of delaying commit and push until the end is historical and does not hold. The PR is created only when the unit is ready; in Analysis the branch is published without a PR. Project rules reference this policy instead of redefining it.

Publish only paths and changes of the authorized, reviewed and validated scope. Record a scope manifesto before staging and check staged diff and inputs after hooks. Preexisting and unexpected changes are not incorporated, discarded or moved automatically. If they cannot be separated safely, block that publication and preserve files. Do not use `git add .` by default.

Create a PR when the unit is ready; in Analysis publish the branch without a PR. Do not close a parent by an individual PR keyword. Validate origin/base combination, concurrent changes and affected tests before integration; confirm result and smoke tests afterwards. Without sufficient guarantee, human merge without administrative bypass. A blocking regression suspends new integrations on the affected branch; a safe fix/revert has a limit and preserves independents, without cascade revert.

A worktree is not a sandbox. Before concurrency, demonstrate restricted write, network/secrets control, execution claims, exclusive ports/databases/volumes/processes and recovery. An expired reservation does not allow killing a process without verifying its identity and owner. Do not build a sandbox or distributed infrastructure in advance.

## Evidence

After deliveries are integrated, preserve a durable summary with references to evidence in the branch/PR history and commits. Before removing handoff from the product tree, confirm evidence publication and store on the card, before cleanup and even before a PR exists, the complete `evidence_commit` and the checkpoint path; reread that index and confirm the commit is recoverable. A subsequent PR references the same proof. Cleanup may change only work artifacts excluded from product inputs. Confirm the final scope again; do not delete the only copy before remote persistence. Do not create a separate evidence branch.

## Accumulated publication scope

The authorized manifesto contains `files` (current index, including empty) and `delivery={base_ref,base_commit,head_commit,files}` (accumulated delivery). Resolve/fetch the configured integration base and pin its SHAs before review. Compare paths and hashes of the entire index against the common ancestor of base/HEAD; that includes changes from previous commits, deletions and renames as removal/addition. Base/HEAD that diverge from the manifesto block. The accumulated set is approved/reviewed by the task scope and its evidence; do not generate authorization automatically from everything on the branch.

The verifier returns the validated Git tree. After hooks/commit, the commit tree must be identical, before push/PR; divergence requires review and affected checks. Also check the PR's effective base/head before publication. This control verifies the delivery's final content; it is not a secret scanner nor an audit of every historical deleted blob. Usual secret controls remain mandatory. Merge remains manual.

## Measurement and implementation limits

Record wall time, human attention, waiting, attempts, useful calls, available tokens/costs, reruns, rework, conflicts, regressions, size/independence, visual reuse and real overlap. Unknown remains unknown; cache consumption is not subscription quota. Do not impose targets without a baseline nor artificially repeat the previous process.
