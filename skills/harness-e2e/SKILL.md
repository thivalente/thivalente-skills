---
name: harness-e2e
description: Generic Harness owner of the `e2e` stage; writes and runs the end-to-end tests. Use when /develop routes to `e2e` and the project binds no owner of its own for it.
---

# End-to-end tests (generic owner)

Process owner of the `e2e` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.e2e` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `e2e.md`, `tests.md`, `correction.md`, `evidence.md`, `closure.md`, `coverage.md`.
2. Project rules: `node <installation>/rules-pack.mjs load e2e --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Write and run the end-to-end tests as `e2e.md` says; keep coverage (`coverage.md`) and evidence (`evidence.md`) current.

## Close

Close only through `develop.close` (`prepare`, then close). The draft state is the whole checkpoint with the closed stages appended to `completed`, each as `checkpoints.<stage> = {status: "done", evidence: [paths]}`, and `current_stage` set to the first unfinished stage in this order: project (closed with branch), spec, frontend, backend, e2e, final_checkpoints, manual, then publish. A stage that does not apply closes with a committed note citing its reason as evidence. Only `closed` completes the stage; the gates in `develop.gates.e2e` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
