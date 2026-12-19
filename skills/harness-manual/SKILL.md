---
name: harness-manual
description: Generic Harness owner of the `manual` stage; runs the manual validation the checkpoint requires. Use when /develop routes to `manual` and the project binds no owner of its own for it.
---

# Manual validation (generic owner)

Process owner of the `manual` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.manual` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `hold.md`, `checkpoint.md`, `aggregate.md`, `closure.md`, `coverage.md`.
2. Project rules: `node <installation>/rules-pack.mjs load manual --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Run the manual validation the checkpoint requires (`checkpoint.md`, `coverage.md`) and record a human hold as `hold.md` says. With `role=aggregate`, follow `aggregate.md`.

## Close

Close only through `develop.close` (`prepare`, then close). Only `closed` completes the stage; the gates in `develop.gates.manual` run at closure and cannot be waived or reported by you. Then return to `/develop`; do not name the next activity.
