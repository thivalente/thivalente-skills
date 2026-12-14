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
3. Accept only an identifier that matches `work_items.id_pattern`. Run the command in `develop.entry`. Discovery is read-only; when the project documents an explicit application option, use it for the named `/develop` execution after verifying the required package. That command discovers the card, recovers the published checkpoint and **coordinates** through `executeDevelop` / `runDevelopCommand`: it chooses the activity, asks the owner to run, persists, rediscovers and continues until a legitimate human stop.
4. Read `outcome`, `wait_for`, `route` and `log`. Do not invent the next activity. Do not ask which command to run next.

If identity, package, board mapping or checkpoint is invalid, stop. Report the blocker. Do not create a branch or write remotely.

## Coordination

The entry command owns the loop. A textual reading of a single `routeDevelop` result is not enough.

| `outcome` | Agent action |
|---|---|
| `invoke` | Load `route.invoke`, execute that owner, persist through the project checkpoint, run **the same** `develop.entry` command again. |
| `waiting` + `human_if_material_gap` | Stop. Ask only the material product question. The same `/develop` resumes. |
| `waiting` + `human_visual_approval` | Present the mocked UI. Stop. Do not decompose, move to Ready or start development. |
| `waiting` + `human_selection` | Stop. Ready is not Todo. |
| `waiting` + `human_intervention` | Read the pending decision in the authoritative checkpoint. Stop until a sufficient human response. |
| `waiting` + `checkpoint_conflict` or `readiness_required` | Reconcile the explicit checkpoint/readiness evidence. Do not implement from status alone. |
| `interrupted` | State already persisted. The same `/develop` resumes. |
| `blocked` | Stop and report. |

While `outcome` is `invoke` or the route has `auto_continue=true` after an owner finishes, continue in this turn without a new user prompt.

## Chain

| `activity` | Meaning |
|---|---|
| `refinement` | Canonical `harness.refinement_skill`. After `REFINED` and verified persistence, continue immediately. |
| `frontend_analysis` | Preparation owner (`owners.project`) until a branch exists, then mocked-frontend owner (`owners.frontend`), including applicable gates. |
| `decomposition` | Owner `owners.decomposition`, or the Harness EXECUTION / VISUAL-APPROVAL procedure when that value is the activity name itself. Persist `done` or `not_applicable` on the **same** checkpoint. |
| `ready` | Owner `owners.ready`: move the card to the configured Ready status. Ready is not permission to implement. |
| `wait_selection` | Stop. Human selects Todo / In Progress. |
| `development` | Existing development owners from `owners.*`. Only after human selection and readiness evidence. An existing development checkpoint resumes its recorded stage, including backend, E2E and manual. |
| `reconcile_requirements` | Project owner records the changed revision, affected activities and evidence on the same checkpoint; preserves unaffected approvals/results and resumes the recorded stage. |
| `reconcile_publication` | Publish owner without repeating a successful write. |
| `done` | Short status and stop. |

`feature-refinement` remains the owner of requirements and `AC-…` criteria. Frontend analysis uses the project's mocked frontend, official mock API, design system in code, provisional contracts and the visual-approval norm. Create or recover the card branch only through the configured project owner after discovery. Do not open a PR in Analysis. Do not weaken Mock API Mode or skip applicable gates.

When the mocked frontend is ready to show, present it. `wait_for=human_visual_approval` is the Analysis pause. Human change requests resume frontend; only a recorded human approval continues to decomposition and Ready.

## Resume

The same `/develop <CARD>` resumes the last unfinished activity. Authorization and a valid human visual approval are not requested again. After an interruption, reconcile published git, card comments and processes before repeating a write. Re-run entry; do not restart refinement when the card is already `REFINED` with `AC-…` criteria. Do not repeat decomposition when the checkpoint already has `decomposition`.

Persist the checkpoint path from `develop.checkpoint` and the `harness:checkpoint` card marker as the owners already do. Decomposition lives on that checkpoint. This skill does not add another state machine.

Apply EXECUTION, section “Fluxo do board e filas”, for all status transitions and the `human_intervention` contract. On a human reply, the responsible owner evaluates sufficiency and records the attributed resolution and affected state before re-entering the same command with application enabled. A visual change request changes `visual` to `changes_requested`; approval records the complete existing visual approval, not only an intervention outcome. Publish the branch checkpoint before pausing or resuming; before a branch, persist the same `state` on the card. The project adapter moves to the appropriate review column and back automatically; never ask the human to move it. Do not create a second state store or infer consent from a column. Preserve the existing merge/publication reconciliation, including integrated acceptance after a confirmed merge.

## Human stops

Stop for material product gaps inside refinement, visual experience approval, visual change requests, selection for development, missing tool permission, exhausted retries, or an unresolved checkpoint conflict. Do not ask for routine technical document approval. Do not auto-approve visuals. Do not enter development from Ready.

## Limits

- No SQLite coordinator, async test executor, sandbox or automatic merge.
- No Figma/Penpot as the approval artifact.
- No implementation of a card the route did not select.
- Session temporary files of delegated skills stay owned by those skills.
