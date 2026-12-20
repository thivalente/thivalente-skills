# /develop entry

> Loaded by the `/develop` entry. Controlled mode: [controlled.md](controlled.md).

## Execution modes

**Assisted**: the user invokes `/develop <CARD>` in the AI tool, which runs the owners and returns to entry. It does not require a coordinator or journal; it uses the same closure-result contract (with the R2 package, the `develop.close` script, which runs `closeStage` without a journal) and the checkpoint as the only resumption source, with the unit contract's technical limits. The expected checkpoint revision refuses a request based on a stale base, but there is no compare-and-swap in Git: overlapping execution is detected by confrontation and readback, not prevented. It does not promise an operational budget, exclusion between worktrees, cost control per launch or automatic continuity: the session and attention belong to the human. A command that only injects text into the tool remains assisted.

## Installation and bootstrap

Before choosing a stage, verify presence and integrity of the installed package and the revision required by the project. Record the norms revision and identification of the skills used. Old skill copies are not selected by name when the project names an explicit canonical path. Revision divergence, a missing norm or a different skill blocks; do not silently consult a default branch or another installation. An update does not replace divergent local files without explicit preservation and checking.

### Entry and recovery

1. Resolve card and unit uniquely; load configuration and the verified normative package. In chat, the single preparation and resume entry is `/develop <CARD>` (package skill `develop`); it does not replace stage owners. The same command chains refinement, preparation, mocked prototyping, decomposition and Ready and stops only at Stops. Decomposition and Ready are executable by the command only when the project binds their owners; until then the command reports the missing capability instead of improvising. Bootstrap/entry/checkpoint paths and owner names come from project configuration.
2. Search remote branches and structured card records; validate correspondence of item/unit, branch and commit. A subtask branch is not ambiguity of the parent branch: the record identifies its role.
3. Recover the same published branch and its checkpoint/handoff/evidence. After publication cleanup, use only the complete `evidence_commit` previously recorded on the card, check ancestry to the branch and load the checkpoint from that commit. A historical publication checkpoint resumes as reconciliation: consult current PR/status/commit before repeating commit/push/create/move. A present but invalid checkpoint does not allow diverting to an old copy. A worktree is not durable. Do not create a new branch before that discovery.
4. Validate fields, order, phase, checkpoints and code references; reconcile external effects and active processes. Missing state does not authorize inferring a stage from a file name. Recover only by a consistent explicit record; material ambiguity blocks, without deleting or restarting work.
5. Compare requirements, base, permissions and evidence; invalidate only what changed. Update the published branch by merge, preserving the approved commit.
6. Continue the last unfinished activity. A human approval already valid is not asked again. An uncertain write result requires consultation before repetition.
