---
name: develop
description: Unique entry to identify a work item, recover Harness state and execute the activity the runtime indicates, from refinement through mocked frontend prototyping, decomposition and Ready. Use when the user invokes /develop, develop <CARD>, or asks to start or resume a card without naming an intermediate command.
---

# Develop

Single `/develop <CARD>` entry. It instructs the AI to execute the activity the runtime indicates and to return to the entry. It does not own the lifecycle: phase, stage, completions and approvals belong to the published checkpoint; the next activity and every stop belong to the runtime and EXECUTION. Reuse installed skills, project configuration and existing gates; do not implement a second workflow.

This is the **assisted mode** of EXECUTION (section "Execution modes"). It works without the journal or coordinator and promises no automatic continuity, claims, process control or operational budget: if the session ends, the human runs the same command again. Controlled mode is a separate script (`develop.run`, outside the model) that this skill does not drive. A command that only injects text into the AI tool stays assisted.

Read [configuration](references/configuration.md), then the installed package's `norms/rules/core.md` and `norms/rules/entry.md`, before acting. Other norm sections named below are loaded by the owner that executes them, not by this entry. Paths, owner names, checkpoint location and board status values come from the project. Do not assume a repository layout, a board column name or a stage-skill filename.

## Entry

1. Load project settings from `.agents/project.json` (and the optional skill file named there). Required Harness keys: `harness.installation`, `harness.source_revision`, `harness.develop_skill`, `harness.refinement_skill`.
2. Verify the canonical package with the command in `develop.bootstrap`. Never a same-named copy elsewhere.
3. Accept only an identifier that matches `work_items.id_pattern`. Run the command in `develop.entry`. Discovery is read-only; when the project documents an explicit application option, use it for the named `/develop` execution after verifying the required package. The command discovers the card, recovers the published checkpoint and returns the runtime decision (`executeDevelop` / `runDevelopCommand`).
4. Read `outcome`, `wait_for`, `route` and `log`. The activity comes only from that decision: do not choose it, infer it from a status, a handoff or a checklist, or ask which command to run next.

An invalid identity, package, board mapping or checkpoint blocks the entry. Report the blocker; do not create a branch or write remotely.

## Executing the decision

| `outcome` | Agent action |
|---|---|
| `invoke` | Load `route.invoke`, execute that activity and close it as EXECUTION defines (below), then run **the same** `develop.entry` command again. |
| `waiting` + `human_visual_approval` | Present the mocked UI and report the wait. Do not decompose, move to Ready or start development. |
| `waiting` + `human_selection` | Report the wait. Ready is not Todo. |
| `waiting` + `human_intervention` | Read the pending decision in the authoritative checkpoint and report it. Resume on a sufficient human response. |
| `waiting` + `checkpoint_conflict` or `readiness_required` | Reconcile the explicit checkpoint/readiness evidence. Do not implement from status alone. |
| `interrupted` | State is already persisted. The same `/develop` resumes. |
| `blocked` | Report the blocker. |
| `stopped` (activity without a bound owner, e.g. `ready`/`decomposition` set to `null`) | Report the missing capability. Do not improvise a procedure. |

Finishing an activity is not a stop. A stop happens only when the runtime returns a wait, a block or a missing-owner stop that EXECUTION lists under "Stops"; the owner, this skill and a handoff do not declare one on their own account, and none of them names the "next skill to call".

Before reporting a technical gate failure as blocked, follow EXECUTION, "Autonomous correction of technical blockers": investigate and attempt the minimal correction, including a pre-existing dependency when necessary; rerun affected checks and continue the same activity. Pre-existing or outside the original card is not by itself a reason to stop. Respect existing correction limits, permissions, and required gates. If a legitimate stop remains, report the concrete cause, evidence and attempts.

## Activities

Owners come from `develop.owners` (configuration). The runtime chooses which one runs.

| `activity` | Meaning |
|---|---|
| `refinement` | Canonical `harness.refinement_skill`. It remains the owner of requirements and `AC-…` criteria. |
| `frontend_analysis` | Preparation owner (`owners.project`) until a branch exists, then mocked-frontend owner (`owners.frontend`), including applicable gates. |
| `decomposition` | Owner `owners.decomposition`. When the project sets it to `null` the capability is not executable: report it and do not improvise a procedure. Records `done` or `not_applicable` on the **same** checkpoint. |
| `ready` | Owner `owners.ready` records readiness in the checkpoint; the entry applies the configured status transition. `null` means not executable: report it. Ready is not permission to implement. |
| `wait_selection` | Waiting for human selection (Ready → Todo); not an activity to execute. In Progress only resumes a valid development checkpoint. |
| `development` | Existing development owners from `owners.*`, only after human selection and readiness evidence. An existing development checkpoint resumes its recorded stage, including backend, E2E and manual. |
| `reconcile_requirements` | Project owner records the changed revision, affected activities and evidence on the same checkpoint; preserves unaffected approvals/results and resumes the recorded stage. |
| `reconcile_publication` | Publish owner, without repeating a successful write. |
| `done` | The runtime concluded the delivery; report the status. |

Frontend analysis uses the project's mocked frontend, official mock API, design system in code, provisional contracts and the visual-approval norm. Create or recover the card branch only through the configured project owner after discovery. Publication follows the EXECUTION publication policy (branch without PR in Analysis). Do not weaken Mock API Mode or skip applicable gates.

When the mocked frontend is ready to show, present it. A visual change request is feedback, never approval; it resumes frontend. Only a recorded human approval lets the runtime continue to decomposition and Ready. Never auto-approve visuals.

## Closing an activity

Closure follows the single contract in EXECUTION, section "Stage closure and persistence (single contract)": the owner requests the transition with verifiable evidence, the runtime validates, the project adapter publishes and confirms, and only then is the stage recorded. Local-only, failed or uncertain publication does not conclude the activity or release a human wait; query the real destination before repeating a write. The owner requests the closure through the project script `develop.close`; only its `closed` result concludes the stage, and the owner does not write the checkpoint. In `/develop`, after publishing, run the same entry again in this conversation: `invoke` hands over to the next owner and is not a wait. This skill neither restates nor extends that contract.

Paths come from `develop.checkpoint` and the `harness:checkpoint` card marker. Decomposition lives on that same checkpoint; this skill adds no other state.

## Resume

The same `/develop <CARD>` resumes the last unfinished activity. Valid human authorization and visual approval are not requested again. After an interruption, reconcile published git, card comments and processes before repeating a write. Re-run the entry; do not restart refinement for a card already `REFINED` with `AC-…` criteria, and do not repeat a decomposition the checkpoint already records.

Status transitions, human interventions and their authoritative publication follow EXECUTION, section "Board flow and queues". The responsible owner interprets a material question or human reply and records its meaning, scope and attribution through the existing checkpoint/publication procedure. The entry mechanically confirms the published checkpoint before a review transition; publication failure blocks the transition. Do not ask the human to move columns or infer consent from a status. Preserve publication reconciliation and integrated acceptance after a confirmed merge.

## Limits

- Technical correction limits come from the unit contract (EXECUTION, "Limits and repetition"); do not copy or renew them here.
- No Figma/Penpot as the approval artifact.
- No implementation of a card the route did not select.
- Session temporary files of delegated skills stay owned by those skills.
