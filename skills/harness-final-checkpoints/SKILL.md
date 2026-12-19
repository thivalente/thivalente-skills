---
name: harness-final-checkpoints
description: Generic Harness owner of the `final_checkpoints` stage; runs the independent technical review of the delivery. Use when /develop routes to `final_checkpoints` and the project binds no owner of its own for it.
---

# Final checkpoints (generic owner)

Process owner of the `final_checkpoints` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.final_checkpoints` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `review.md`, `evidence.md`, `checkpoint.md`, `aggregate.md`, `correction.md`, `closure.md`, `coverage.md`.
2. Project rules: `node <installation>/rules-pack.mjs load final_checkpoints --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Run the independent technical review (`review.md`) of the delivered scope and check evidence and coverage (`evidence.md`, `coverage.md`). With `role=aggregate`, follow `aggregate.md`.

## Close

Close only through `develop.close` (`prepare`, then close). Only `closed` completes the stage; the gates in `develop.gates.final_checkpoints` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
