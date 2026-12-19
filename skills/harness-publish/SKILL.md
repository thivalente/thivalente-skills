---
name: harness-publish
description: Generic Harness owner of the `publish` stage; publishes the delivery. Use when /develop routes to `publish` and the project binds no owner of its own for it.
---

# Publication (generic owner)

Process owner of the `publish` stage of `/develop`. It holds no stack or project rule: those come from the project's rule pack. A project skill bound in `develop.owners.publish` replaces this one.

## Load

1. From `<installation>/norms/rules/` (`harness.installation` in `.agents/project.json`): `core.md`, `publish.md`, `aggregate.md`, `closure.md`.
2. Project rules: `node <installation>/rules-pack.mjs load publish --root <project root> --paths <touched paths, comma-separated>`. Follow every rule it prints by ID; they add to the norms and never override them. Without a pack, only the norms and `develop.gates` apply.
3. Paths, commands and board values from `.agents/project.json`. Do not assume a repository layout.

## Do

Publish as `publish.md` says, without repeating a successful write: verify the published branch, open the pull request with the project's host and move the card to the column `develop.status_values.awaiting_merge`. The entry then routes `reconcile_publication`, which only reconciles. Merge is a human act; never merge. With `role=aggregate`, follow `aggregate.md`.

## Close

Close only through `develop.close` (`prepare`, then close). The draft state is the whole checkpoint with the closed stages appended to `completed`, each as `checkpoints.<stage> = {status: "done", evidence: [paths]}`, and `current_stage` set to the first unfinished stage in this order: project (closed with branch), spec, frontend, backend, e2e, final_checkpoints, manual, then publish. A stage that does not apply closes with a committed note citing its reason as evidence. Only `closed` completes the stage; the gates in `develop.gates.publish` run at closure and cannot be waived or reported by you. Then return to `/develop`; do not name the next activity.
