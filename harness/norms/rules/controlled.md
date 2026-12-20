# Controlled mode and machine change

> Loaded by the controlled-mode operator (`develop.run`).

## Execution modes

**Controlled** requires the local coordinator (implemented in R2; the project's `develop.run` script), invoked outside the model, with a controllable and observable AI interface. The first controlled entry of a unit requires explicit authorization, recorded as a journal operation, without a new checkpoint metadata field; the coordinator reconciles with the checkpoint before any controlled-mode promise holds. A missing journal or unknown import, without that authorization, suspends the unit; it never zeros the budget. Returning to assisted after suspending and reconciling is a human responsibility, with no mechanical safeguard: assisted mode does not read the journal, and the risk of overlapping execution in that interval is accepted and declared.

The mode is a property of the execution, not of the project or the tool. Before the R2 package is installed, controlled mode is not in force; a project norm, skill or instruction does not promise its behavior beyond what the installed package and tests prove.

## Entry and recovery

A working copy is disposable; publish it according to the publication policy. Before changing machine, suspend or end the previous execution and confirm processes/reservations, publish the checkpoint. In controlled mode, also publish a compact transfer receipt (consumed limits and operation references), immutable evidence without control effect. Local SQLite does not offer a lock between machines. Simultaneous execution on different machines remains a future evolution, with shared coordination to design and validate.

## Measurement and implementation limits

**AI adapters.** The kernel does not name an AI tool and there is no default adapter: controlled mode requires `--adapter <name>` or `develop.adapter`. The project declares `develop.adapters {name: path relative to the root}`; each ESM module exports `default {name, buildLaunch, parse}`. An absolute path, one that leaves the root or one via symlink is refused. `claude` and `codex` are built into the package (reserved names). Permission is a neutral intent `{denyPaths, commands}` that each adapter translates: `claude` applies it; `codex` applies only sandbox, without path denial (limit). The adapter may declare intents it does not apply (`unapplied(permission) -> string[]`, optional); controlled mode refuses them without explicit acceptance (flag `--accept-unenforced`, implemented by the project adapter). The project adapter is code executed in the coordinator process, with the repository's trust, and its file is denied to the owner.

The local coordinator (`tools/coordinator.mjs`, with `executor.mjs`, `journal.mjs` and `adapters.mjs`; implemented in R2, in force with the installed package) applies the runtime decision: it reserves the operation, launches, observes, reconciles and reconsults the runtime. It does not decide flow nor keep another phase. Result of the comparisons required before implementing it: Symphony, **do not reuse** (documentary study, reference implementation not executed; waiver of execution approved by the user on 2026-12-15: [gate 0](reviews/R2-GATE-0-SYMPHONY-2026-12-15.md)); TLC checkers, **build** (gate 7, reason in SELECTION); native interfaces, **minimal adapters** of our own (built-in `claude -p` and `codex exec --json`; others by the project), without a common SDK; Spec Kit, decomposition method in R4a; OpenSpec, discarded (continuity is the checkpoint's). Milestones and gates only in the ROADMAP. Test one delivery and its recovery before two independent executions. Board triggers, other trackers, routing and distributed execution depend on demonstrated benefit; they are not current capabilities.
