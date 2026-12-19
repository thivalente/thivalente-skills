---
name: harness-spec
description: Generic Harness owner of the `spec` stage; writes the technical specification of the approved scope. Use when /develop routes to `spec` and the project binds no owner of its own for it.
---

# Specification (generic owner)

Process owner of the `spec` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.spec` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `identity.md`, `tests.md`, `closure.md`, `criteria.md`, `coverage.md`, `planning.md`.
2. Project rules: `node <installation>/rules-pack.mjs load spec --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Write the specification of the approved scope: acceptance criteria and coverage matrix (`criteria.md`, `coverage.md`), the technical plan after visual approval (`planning.md`) and the planned tests (`tests.md`). Requirement changes follow `identity.md`.

## Close

Close only through `develop.close` (`prepare`, then close). Only `closed` completes the stage; the gates in `develop.gates.spec` run at closure and cannot be waived or reported by you. Then return to `/develop`; do not name the next activity.
