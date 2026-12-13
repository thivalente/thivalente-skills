---
name: develop
description: Unique entry to identify a work item, recover Harness state, refine when needed, prototype the mocked frontend in Analysis, and wait for human visual approval. Use when the user invokes /develop, develop <CARD>, or asks to start or resume a card without naming an intermediate command.
---

# Develop

Coordinate one work item from a single `/develop <CARD>` invocation. Do not implement a second workflow. Reuse installed skills, project configuration and existing gates. Do not start a product pilot unless the user names that card and this skill selects it.

## Entry

1. Read `.agents/project.json` and `.cursor/project-profile.json` when present.
2. Verify the canonical Harness package: `node .cursor/scripts/harness-bootstrap.mjs verify`. Use `harness.develop_skill` and `harness.refinement_skill` from that package; never a same-named copy elsewhere.
3. Accept only an identifier that matches `work_items.id_pattern`. Run `node .cursor/scripts/harness-entry.mjs <CARD>` (or the project equivalent). That command discovers the card, recovers the published checkpoint and prints `develop` with `activity`, `invoke`, `wait_for` and `auto_continue`.
4. Follow that route. Do not ask which command to run next. Do not invent a parallel question protocol.

If identity, package, board mapping or checkpoint is invalid, stop. Report the blocker. Do not create a branch or write remotely.

## Resume

The same `/develop <CARD>` resumes the last unfinished activity. Authorization and a valid human visual approval are not requested again. After an interruption, reconcile published git, card comments and processes before repeating a write.

Persist the project checkpoint (`docs/ai-handoffs/<CARD>/_state.json` when that convention exists) and the `harness:checkpoint` card marker as the owners already do. This skill does not add another state machine.

## Activities

Execute only the owner named in `develop.invoke`. Load that skill and follow it. Owners:

| `invoke` | Owner |
|---|---|
| `feature-refinement` | Canonical `harness.refinement_skill` |
| `workflow-stage-0-project` | Project stage-0 skill |
| `workflow-stage-2-frontend` | Project frontend skill, Analysis phase A when `activity` is `frontend_analysis` |
| other `workflow-stage-*` | The matching project stage skill |

`feature-refinement` remains the owner of requirements and `AC-…` criteria. After it returns `REFINED` and verified card persistence, immediately continue this skill without a new user command: run entry again and follow the new route.

`frontend_analysis` uses the project's mocked frontend, official mock API, design system in code, provisional contracts and the visual-approval norm. Create or recover the card branch only through stage 0 after discovery. Do not open a PR in Analysis.

When the mocked frontend is ready to show, present it and **stop**. `wait_for` human visual approval is the only intended pause in Analysis. Do not start decomposition, Ready movement, Todo development or backend in that pause.

After a recorded human visual approval, the same command resumes: entry must show `phase=ready` and `wait_selection` until the card is selected for development (`Todo` / `In Progress`). Development then continues through existing stage skills. Do not treat Ready as permission to implement.

`wait_selection` and `done` produce a short status and stop. `reconcile_publication` uses the publish owner without repeating a successful write.

## Human stops

Stop for material product gaps inside refinement, visual experience approval, missing tool permission, exhausted retries, or an unresolved checkpoint conflict. Do not ask for routine technical document approval.

## Limits

- No SQLite coordinator, async test executor, sandbox or automatic merge.
- No Figma/Penpot as the approval artifact.
- No implementation of a card the route did not select.
- Session temporary files of delegated skills stay owned by those skills.
