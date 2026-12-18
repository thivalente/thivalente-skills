---
name: issues
description: Lists and executes the active engineering issue register of a project. Use when the user invokes /issues, /issues <ID> [<ID> ...] or /issues All, or asks to list, run or resume registered issues.
---

# Issues

Entry for the active issue register defined by the Harness issue rules (`docs/ISSUE-RULES.md` in the Harness source, `## Command contract`). The deterministic part is the package module `issues.mjs`: it reads the register, validates the selection, decides eligibility and order, and records status changes. This skill executes the planned issues with the existing workflow; it adds no coordinator, state machine or state store. The register is the progress record; evidence and resumption details stay in the project's existing handoff.

Talk to the user in the language they use. Repository content, commands and code stay in English.

## Locate

1. Installation: `harness.installation` from the project's `.agents/project.json` when set (expand `~`); otherwise the installation named by the host binding that loaded this skill; otherwise the Harness installation that contains this file (two directories above it). The module is `<installation>/issues.mjs`. If the project names `develop.bootstrap`, verify the package with it first. If the module is missing, report it and stop. Do not use a same-named copy elsewhere and do not edit the register by hand to emulate the command.
2. Run every command from the project root (the workspace of the conversation), or pass `--root <project root>`. The register path is `issues.register` when set, else `docs/ISSUES.md`; the module resolves it.

## Host binding

The installed skill is the only procedure. A host makes it reachable as `/issues` with a thin binding that names the installation and points here, never a copy of these instructions: a user skill named `issues` (for example `~/.cursor/skills/issues/SKILL.md` for Cursor, `~/.agents/skills/issues/SKILL.md` for Codex) or a project command file. Re-point the binding when a new installation is adopted.

## Invocation

| User input | Command | Effect |
|---|---|---|
| `/issues` | `node <module> --json` | List every active issue: ID, title, status and the one- or two-line summary. Read-only; change nothing, start nothing. |
| `/issues <ID> [<ID> ...]` | `node <module> <ID> ... --json` | Plan only the selected issues. |
| `/issues All` | `node <module> All --json` | Plan every active issue. |

Exit code 1 means the register or the selection is invalid (unknown, malformed or duplicated ID, `All` mixed with IDs); with `--json` the output is `{error, errors}`. Report every error and execute nothing. Never replace a rejected ID with another issue and never add an unselected issue, except through `All`.

The plan returns `run` (ordered, each `start` or `resume`), `awaiting` (ready for validation, not executed again) and `skipped` (with `reason`: `blocked`, `deferred` or `dependency`, and a `detail`). Report skipped and awaiting issues with their reasons before working.

## Execution

Work through `run` one issue at a time, in the given order:

1. Re-read the issue entry, its prerequisites, the relevant canonical contracts and the resumption record in the existing handoff. If a prerequisite or a required decision is missing, report it; do not work on a different issue.
2. `node <module> --set <ID> in-progress` before changing anything for that issue (skip when the action is `resume`).
3. Execute within the issue's authorized scope, applying the project's execution and acceptance norms: agreed expected behavior before a functional change (the issue's objective and completion condition are that agreement unless they leave a material gap, which is a decision to ask), evidence appropriate to the change, independent review in a fresh context, fail-to-pass tests for reproducible defects. If the host cannot start an independent review, say so; the review stays part of the pending validation and is never claimed.
4. When several issues are selected, group related work: reuse analysis, test runs and evidence that remain valid for the current revision. Check each issue's completion conditions separately and record its evidence separately.
5. Only after the issue's own completion checks have passed: `node <module> --set <ID> ready-for-validation`. Record the evidence and resumption point in the project's existing handoff; when the project has none, report them in the reply and in the commit message of that issue's work, without creating a new state file. Then re-run the plan with the same selection and continue with the next `run` item; a dependency awaiting validation releases dependents only within the same selection.
6. On a blocker that needs a person: `node <module> --set <ID> blocked`, add one sentence with the cause to the entry's objective paragraph (prose, never the field line), and continue only with issues that do not depend on it.

Stop the run and report when a material decision, a person's resolution or a separately authorized effect is required, or when the applicable technical limit is reached. Selecting an issue never authorizes installation, merge, integration, publication outside the authorized scope, destructive operations or access to secrets: keep the existing authorization for each of them.

## Resume

After an interruption the user repeats the same command. The plan re-reads the register: `in progress` issues come first as `resume`, finished ones are `awaiting`. Reconcile published work before repeating a write.

## Acceptance

Remove an issue only after its validation and the user's explicit acceptance in this conversation: `node <module> --remove <ID> --accepted`. The module refuses issues that are not ready for validation or whose dependencies are still active. Issues that were not accepted stay in the register with their status; if validation rejects one, set it back to `in-progress` and record the remaining defect in its entry. Commits made while working reference the issue ID; the removal commit records the issue ID and outcome.
