---
name: harness-frontend
description: Generic Harness owner of the `frontend` stage; builds the mocked frontend and records visual approval. Use when /develop routes to `frontend` and the project binds no owner of its own for it.
---

# Mocked frontend (generic owner)

Process owner of the `frontend` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.frontend` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `frontend.md`, `visual.md`, `tests.md`, `correction.md`, `closure.md`.
2. Project rules: `node <installation>/rules-pack.mjs load frontend --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Build or adjust the mocked frontend and present it for visual approval (`visual.md`); record approval or feedback as `frontend.md` says. Never approve visuals yourself.

## Close

Close only through `develop.close` (`prepare`, then close). Only `closed` completes the stage; the gates in `develop.gates.frontend` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
