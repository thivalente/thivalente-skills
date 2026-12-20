# Visual approval on the mocked frontend

> From VISUAL-APPROVAL. Loaded by the `frontend` owner.

Global norm (D-78 to D-84, D-87). Visual approval through an external design tool is not part of the flow.

Principle: the real frontend, with simulated data and the Design System in code, is the approval artifact **and** the implementation base. The user approves the experience; they do not review code, contracts or architecture. The AI is accountable for technical quality with the gates the project already has. Nothing here creates a second frontend, a disposable prototype, a parallel catalog or a synchronization process.

## 3. Flow in Analysis (card with visual impact)

1. Run refinement and consolidate requirements, acceptance criteria with stable ID `AC-<key>-<seq>` and behavior examples in the card body (`ACCEPTANCE-CRITERIA.md`). The `develop` skill chains this step, preparation and the mocked frontend from `/develop <CARD>`, without an intermediate command.
2. Identify the visual impact.
3. Create the card branch from the updated integration branch, in a worktree when applicable (section 7).
4. Develop the mocked frontend according to section 4, applying the project's existing frontend-with-mocks process.
5. Run the applicable project gates (section 6).
6. Present the functionality: the user accesses the mocked frontend and navigates. Waiting and resume follow Analysis Review according to EXECUTION.md Board flow and queues.
7. Adjust according to feedback and rerun affected validations, until approval. There is no artificial round limit. Behavior change approved in this iteration is incorporated into the card body (criterion created, changed or removed, without renumbering IDs).
8. Record the approval: publish the branch and record the marker on the card (section 7).

Visual approval happens before finishing decomposition and entering Ready. The produced code is **not** integrated into the integration branch and does **not** open a PR in Analysis.

## 4. Scope of the mocked frontend

It reuses the project's frontend-with-mocks process, with the interactions needed to evaluate the experience, when applicable: navigation, forms, filters, listings, dialogs, visual states, validations shown to the user, responsiveness and simulated behaviors. It is not a static representation. The goal is a reusable frontend, close to the definitive one, without implementing the backend.

Components, tokens, styles and Design System patterns in code are reused; shared components or changes are created in code only when needed and evaluated visually in the same approval.

## 5. Provisional contracts

Absence of definitive technical planning does not authorize improvised mocks or contracts.

- **Existing screen or feature:** reuse existing contracts, services, DTOs and handlers; extend only when needed, preserving the feature's patterns.
- **New screen or feature:** propose the needed contracts and create simulated endpoints, DTOs and other structures through the project's mechanisms and naming patterns.
- Contracts created or changed in Analysis are **provisional**, with enough quality to be reused. They do not require human review in Analysis.

- The project keeps an objective reference of API patterns (naming, contracts, DTOs, pagination and filters, errors, permissions, frontend services, mock organization, contract extension). Reuse what exists; complement only real gaps.

## 5a. Requirements and acceptance criteria

Requirements, criteria and behavior examples live in the card body, with IDs `AC-<key>-<seq>`, according to `ACCEPTANCE-CRITERIA.md` (D-85). In this norm: visual approval incorporates approved behavior changes into the card, and decomposition distributes criteria among subtasks.

## 6. Gates and responsibilities

The project's frontend-with-mocks gates apply **in full** to the mocked frontend. Do not replace validators with superficial checks or create parallel gates.

Adapting a gate is admissible only because, in Analysis: the contract is still provisional, the backend does not exist or definitive technical planning has not occurred. Each adaptation records: the original validation, why it cannot happen in Analysis, in which stage it will happen and how it preserves the purpose. The project publishes that mapping in its configuration. No validation needed for the final delivery is lost. A gate that depends on an approved contract or on behavior documentation that does not yet exist (e.g. criteria coverage matrix) is **deferred** to In Progress, where it is mandatory; never recorded as fulfilled in Analysis.

| Responsibility | Human | AI |
|---|---|---|
| UI, UX, navigability, interactions, perceived behavior | Approves | Implements and adjusts |
| Code, contracts, architecture, gates | Does not review | Accounts for them, with the project's patterns and gates |
| Complete independent technical review | Does not require a second human code review | Kept at the end of development (D-45, D-46) |
| Functional validation of the integrated delivery | When applicable (D-57) | Prepares evidence |

Visual approval is not technical approval nor completion of the feature. A card is not Done because an interface was approved.

The agent may use a local server, browser and interface-test automation to verify what it implemented during the visual phase, respecting the project's other restrictions (own port per worktree, terminating processes it started, not occupying shared resources).

## 7. Branch, record and continuity

Apply the single `EXECUTION.md` contract for identity, checkpoint, discovery and evidence. A simple card's branch is the same in Analysis and development. Publish according to the `EXECUTION.md` publication policy, without a PR in Analysis. Worktree and server are disposable.

The `harness:visual-approved` marker identifies project/item/unit, branch role, approved commit/base, requirements/criteria revision and snapshot, human-decision reference, date, command/route, scope and evidence. The checkpoint uses the required fields and reference checks defined in EXECUTION (`decision`, commit/base, requirements, scope and gates), including after changing phase. An isolated approved field is never enough. The published checkpoint records approved visual phase and deferred gates; it does not mark the definitive frontend complete.

## 9. Gates and technical approvals

Human approval is of the experience. Contract, matrix, checklist, planning, use case, correction and technical closure proceed automatically within the authorized scope, with gates and independent review. Matrix/tests deferred in the visual phase are never declared passed. A critical criterion without automation requires an explicit human exception according to `ACCEPTANCE-CRITERIA.md`.

## 11. Design System

The source of truth is the application code. There is no library, screen catalog or inventory in an external tool. DS documentation and adoption rules belong to the project.
