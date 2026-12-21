# Configuration

These instructions are interpreted by the agent. They are not a new plugin system.

Resolution order (highest first): explicit task/user settings; `.agents/skills/develop.json` when present; `.agents/project.json`; built-in defaults. Merge by named setting. Explicit null disables an optional setting. Missing keys inherit. Resolve paths from the workspace root. Do not guess files from another project's layout.

`.agents/project.json` is shared. For this skill consume `language`, `work_items`, `criteria`, `harness` and `develop`. Unrelated keys do not authorize operations.

## `harness`

Canonical `installation`, exact `develop_skill` and `refinement_skill` paths. Project scope locks `source_revision` and `bundle_digest`; a global copy has its own record. `develop.bootstrap` verifies either.

## `develop`

- `bootstrap`: command or script path that verifies the installed package. Default: none (block; the project must name how to verify).
- `entry`: command or script path that identifies the card, recovers the published checkpoint and prints `develop`. Default: none (block).
- `checkpoint`: path template for the published delivery checkpoint, with `{id}` for the work-item identifier. Default: none; use the path the project's entry already publishes.
- `close`: script path for the single stage-closure command. Required for any stage closure and for `--apply` (the entry processes a pending close request only then). Contract: `<script> prepare <ID> <draft.json>` writes the close request from the owner's draft (stages or `kind: update`, proposed state, evidence and scope paths; the script derives revision and hashes); `<script> <ID>` validates, publishes, re-reads and prints `{"status": ...}`; exit 0 only for `closed` (and `prepared`). `null` or absent = capability unavailable: owners must not claim a stage closed, `--apply` blocks, and the project must say how checkpoints are published.
- `run`: optional script path for controlled mode (`<script> <ID> [--authorize-controlled --by <name> --reference <ref>] [--adapter <name>] [--accept-unenforced] [--journal <path>]`), which chains owners through the installed coordinator under a journal. `null` or absent = controlled mode unavailable; only the assisted `/develop` runs. It needs `close` and an installation that carries the coordinator modules.
- `adapter` and `adapters`: AI adapter for controlled mode. `adapters` maps a name to a project-relative `.mjs` module (absolute or out-of-root paths are refused; names of the package's built-in adapters are reserved); `adapter` or `--adapter` picks one. Default: none (block). An adapter that does not apply part of the owner permission (`unapplied`) blocks the run unless `--accept-unenforced`, which is recorded in the result. See Harness EXECUTION, section "Measurement and implementation limits" (AI adapters).
- `profile`: optional path to board/git adapter settings (status names, branch prefixes, repository). Default: none.
- `owners`: map of activity keys to skill names or SKILL.md paths; `null` marks the activity as not executable (the entry reports it as stopped without an owner). Unknown keys are ignored. A missing key uses the Harness default: generic `harness-<activity>` (`_` → `-`); `feature-refinement` for `refinement`.
- `rules`: optional path of the project's rule pack manifest (`rules-pack.mjs`, checked by `doctor`).
- `status_values`: optional map of the ten logical board keys from EXECUTION (`backlog`, `to_analyze`, `analysis`, `analysis_review`, `ready`, `todo`, `in_progress`, `human_review`, `awaiting_merge`, `done`) to board names. If absent, read them from `profile`. Project adapters may also pin the existing option IDs and must reject mismatches rather than recreate options.

Owner keys: `refinement`, `project`, `frontend`, `decomposition`, `ready`, `spec`, `backend`, `e2e`, `final_checkpoints`, `manual`, `publish`.

This skill never hardcodes a host repository, a handoff folder, a stage-skill filename or a board column.
