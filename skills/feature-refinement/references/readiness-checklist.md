# Readiness gate

Ask whether an independent downstream planner could specify observable scenarios without silently inventing a material rule.

REFINED requires all applicable conditions:
- Objective, actors, scope and exclusions are coherent.
- Material rules, permissions, states, inputs, validations, error paths, outcomes and side effects are defined or explicitly accepted.
- Every material requirement and approved decision has at least one corresponding observable acceptance criterion (or an explicitly justified non-testable prerequisite). Check coverage in both directions; criteria must not invent requirements. Include material negative cases and regression criteria for affected existing behavior. For complex changes use short requirement/criterion IDs or an equivalent compact mapping; simple changes may use direct grouping. Vague intentions alone do not pass.
- Material quality constraints (such as accessibility, performance, integrity, availability and compatibility) are observable and covered where applicable.
- Contradictions between desired behavior and existing sources are resolved or explicitly identified as intentional changes.
- Architectural feasibility, dependencies and relevant legal/security risks are sufficiently understood; no unresolved material constraint forces guessing.
- Remaining uncertainties are nonblocking, described with impact and owner/next action when known.

Otherwise BLOCKED. For each blocker identify missing decision, why it matters, and next action/owner if known. Never promote an unapproved assumption to an accepted rule. A prerequisite explicitly accepted by the user can be recorded as a dependency only if the remaining functional specification is coherent without guessing; downstream execution must still respect it.

Readiness concerns functional refinement only. Publication status, implementation readiness, design approval and test execution are separate.
