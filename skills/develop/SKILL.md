---
name: develop
description: Unique entry to identify a work item, recover Harness state, chain refinement through mocked frontend prototyping, then decomposition and Ready after visual approval. Use when the user invokes /develop, develop <CARD>, or asks to start or resume a card without naming an intermediate command.
---

# Develop

Coordinate one work item from a single `/develop <CARD>` invocation. Do not implement a second workflow or a full coordinator. Reuse installed skills, project configuration and existing gates. Do not start a product pilot unless the user names that card and this skill selects it.

Read [configuration](references/configuration.md) before acting. Paths, owner names, checkpoint location and board status values come from the project. Do not assume a repository layout, a board column name or a stage-skill filename.

## Entry

1. Load project settings from `.agents/project.json` (and the optional skill file named there). Required Harness keys: `harness.installation`, `harness.source_revision`, `harness.develop_skill`, `harness.refinement_skill`.
2. Verify the canonical package with the command in `develop.bootstrap`. Never a same-named copy elsewhere.
3. Accept only an identifier that matches `work_items.id_pattern`. Run the command in `develop.entry`. That command discovers the card, recovers the published checkpoint and prints `develop` with `activity`, `invoke`, `wait_for` and `auto_continue`.
4. Follow that route. While `auto_continue` is true, run the named owner, persist through the project's checkpoint, then run entry again. Do not ask which command to run next.

If identity, package, board mapping or checkpoint is invalid, stop. Report the blocker. Do not create a branch or write remotely.

## Chain

| `activity` | Meaning |
|---|---|
| `refinement` | Canonical `harness.refinement_skill`. After `REFINED` and verified persistence, continue immediately. |
| `frontend_analysis` | Preparation owner (`owners.project`) until a branch exists, then mocked-frontend owner (`owners.frontend`). |
| `decomposition` | Owner `owners.decomposition`, or the Harness EXECUTION / VISUAL-APPROVAL procedure when that value is the activity name itself. |
| `ready` | Owner `owners.ready`: move the card to the configured Ready status. Ready is not permission to implement. |
| `wait_selection` | Stop. Human selects Todo / In Progress. |
| `development` | Existing development owners from `owners.*`. |
| `reconcile_publication` | Publish owner without repeating a successful write. |
| `done` | Short status and stop. |

`feature-refinement` remains the owner of requirements and `AC-…` criteria. Frontend analysis uses the project's mocked frontend, official mock API, design system in code, provisional contracts and the visual-approval norm. Create or recover the card branch only through the configured project owner after discovery. Do not open a PR in Analysis.

When the mocked frontend is ready to show, present it. `wait_for=human_visual_approval` is the Analysis pause. Do not start decomposition or Ready during that pause.

After a recorded human visual approval, the same command continues: decomposition (or `not_applicable` when the unit stays whole), then Ready, then `wait_selection`. Do not treat Ready as Todo.

## Resume

The same `/develop <CARD>` resumes the last unfinished activity. Authorization and a valid human visual approval are not requested again. After an interruption, reconcile published git, card comments and processes before repeating a write. Re-run entry; do not restart refinement when the card is already `REFINED` with `AC-…` criteria.

Persist the checkpoint path from `develop.checkpoint` and the `harness:checkpoint` card marker as the owners already do. This skill does not add another state machine.

## Human stops

Stop for material product gaps inside refinement, visual experience approval, selection for development, missing tool permission, exhausted retries, or an unresolved checkpoint conflict. Do not ask for routine technical document approval.

## Limits

- No SQLite coordinator, async test executor, sandbox or automatic merge.
- No Figma/Penpot as the approval artifact.
- No implementation of a card the route did not select.
- Session temporary files of delegated skills stay owned by those skills.
