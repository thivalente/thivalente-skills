---
name: harness-project
description: Generic Harness owner of the `project` stage; prepares the card before and around its branch. Use when /develop routes to `project` and the project binds no owner of its own for it.
---

# Project preparation (generic owner)

Process owner of the `project` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.project` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `hold.md`, `unit.md`, `identity.md`, `checkpoint.md`, `closure.md`, `correction.md`, `visual-continuity.md`.
2. Project rules: `node <installation>/rules-pack.mjs load project --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Discover or create the card branch (`unit.md`), record a human hold or the pre-branch record (`hold.md`), and reconcile changed requirements and visual approval (`identity.md`, `visual-continuity.md`) on the same checkpoint (`checkpoint.md`).

## Close

Close only through `develop.close` (`prepare`, then close). Only `closed` completes the stage; the gates in `develop.gates.project` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
