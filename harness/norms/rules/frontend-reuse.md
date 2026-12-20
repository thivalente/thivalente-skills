# Reuse the approved frontend in decomposition

> Loaded by the `decomposition` owner.

Preserve the Analysis branch and the approved commit as an immutable reference. During decomposition, map each approved change and each criterion to its owning unit. Keep a compact inventory of origin, commits/files or excerpts, destination, dependencies and integration decision. A shared change has a single owner and integrates before consumers.

When the approved code already corresponds to a safe unit, reuse its branch. For independent units, create a branch from the updated base and apply only the coherent commits of that unit; if the approved commit mixes units, extract a delimited patch of the diff from the approved base to the approved commit, review its content and record origin and destination. Do not merge or cherry-pick the entire frontend into each subtask. Do not rewrite the approved commit or rebuild the screen. Already integrated changes are consumed by the base, never reapplied.

Each extraction verifies scope, dependencies, absence of improper parts and equivalence of the assumed experience. When the cut is not safe, reorganize the unit or justify the intermediate; do not change the incremental strategy merely to ease code transport. Final equivalence is verified on the integrated set, keeping reapproval only for a material experience change. Mocks remain at the official edge and outside the real bundle according to the project's gates.

## Decomposition and integration (VISUAL-APPROVAL §10)

Integrable unit, branch and PR per subtask, intermediate, subtask and parent Done and distribution of the approved frontend (immutable approved commit, one owner per change, extraction by delimited patch) follow exclusively `EXECUTION.md`, sections Integrable unit and Git and Reuse the approved frontend in decomposition. In this norm: mocks remain isolated and outside the real bundle, an incomplete part is not exposed, and when integrating units the interactions and final experience are revalidated, with reapproval only if the experience is materially changed.
