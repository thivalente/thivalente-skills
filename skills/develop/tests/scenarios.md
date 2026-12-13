# Develop routing scenarios

Deterministic expectations for `runtime.routeDevelop`. Agent execution of the full owners is out of scope here.

1. Card without `AC-…` or `REFINED` → `activity=refinement`, `invoke=feature-refinement`, `auto_continue=true`.
2. `BLOCKED` without `REFINED` → same invoke, `wait_for=human_if_material_gap`.
3. `REFINED` with criteria, Analysis/Backlog, no branch → `frontend_analysis` via `workflow-stage-0-project` even if not Todo.
4. Resume Analysis `current_stage=frontend` → `workflow-stage-2-frontend`.
5. Ready, not selected → `wait_selection`, `auto_continue=false`.
6. Todo or In Progress after visual approval → `development` via spec or project owner.
7. Missing item identity → throw; do not guess.
