---
name: harness-backend
description: Generic Harness owner of the `backend` stage; implements the backend of the approved specification. Use when /develop routes to `backend` and the project binds no owner of its own for it.
---

# Backend (generic owner)

Process owner of the `backend` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.backend` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `tests.md`, `correction.md`, `evidence.md`, `closure.md`, `coverage.md`.
2. Project rules: `node <installation>/rules-pack.mjs load backend --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Implement the approved specification with its tests (`tests.md`); keep the coverage matrix (`coverage.md`) and the evidence (`evidence.md`) current.

## Close

Close only through `develop.close` (`prepare`, then close). The draft state is the whole checkpoint with the closed stages appended to `completed`, each as `checkpoints.<stage> = {status: "done", evidence: [paths]}`, and `current_stage` set to the first unfinished stage in this order: project (closed with branch), spec, frontend, backend, e2e, final_checkpoints, manual, then publish. A stage that does not apply closes with a committed note citing its reason as evidence. Only `closed` completes the stage; the gates in `develop.gates.backend` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
