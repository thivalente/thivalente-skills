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

Build or adjust the mocked frontend and present it for visual approval (`visual.md`); record approval or feedback as `frontend.md` says. Never approve visuals yourself. With `visual.status=not_applicable` there is nothing to build or approve: close the stage with evidence that cites the recorded N/A reason.

## Close

Close only through `develop.close` (`prepare`, then close). The draft state is the whole checkpoint with the closed stages appended to `completed`, each as `checkpoints.<stage> = {status: "done", evidence: [paths]}`, and `current_stage` set to the first unfinished stage in this order: project (closed with branch), spec, frontend, backend, e2e, final_checkpoints, manual, then publish. A stage that does not apply closes with a committed note citing its reason as evidence. Only `closed` completes the stage; the gates in `develop.gates.frontend` run at closure and cannot be waived or reported by you. Correct technical failures as `correction.md` says before reporting a block. Then return to `/develop`; do not name the next activity.
