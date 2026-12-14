# Develop chaining scenarios

Deterministic expectations for `runtime.routeDevelop` and `runtime.runDevelopChain`. Routing alone is not sufficient; the chain test runs simulated owners.

1. Card without `AC-…` or `REFINED` → `activity=refinement`, `invoke` from `owners.refinement` or `feature-refinement`, `auto_continue=true`.
2. `BLOCKED` without `REFINED` → same invoke, `wait_for=human_if_material_gap`.
3. `REFINED` with criteria, Analysis/Backlog, no branch → `frontend_analysis` via `owners.project`.
4. Resume Analysis with branch and visual in progress → `owners.frontend`.
5. Visual `awaiting_approval` → `wait_for=human_visual_approval`, `auto_continue=false`.
6. Recorded visual approval (or visual N/A) while not selected → `decomposition`, then `ready`, then `wait_selection`.
7. Ready, not selected → `wait_selection`. Ready is not Todo.
8. Todo or In Progress after visual approval → `development` via `owners.spec` or `owners.project`.
9. Interrupt before the frontend owner, then resume with the same chain: refinement must not run again.
10. Missing item identity → throw; do not guess.
