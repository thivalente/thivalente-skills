# Readiness gate

Ask whether a downstream planner can specify the requested observable behavior without inventing a material rule. Unspecified peripheral cases retain existing behavior; optional enhancements and technical decisions alone do not block.

REFINED requires all applicable conditions:
- Relevant functional examples have explicit human approval tied to the presented content and requirements revision. Reuse a valid prior approval; a write permission or missing response is not approval. Corrections and material changes require approval only for affected examples.
- Objective, actors, scope and exclusions are coherent.
- Material rules, permissions, states, inputs, validations, error paths, outcomes and side effects are defined or explicitly accepted.
- Every retained material requirement and approved decision, checked against original evidence and subsequent approved changes, has at least one corresponding observable acceptance criterion (or an explicitly justified non-testable prerequisite). Check coverage both ways; criteria need evidence or labeled necessary entailment with its basis. Include material negative cases and regression criteria for affected existing behavior. Every criterion has a stable ID, criticality and, for complex rules, behavior examples, as defined in the [output contract](output-contract.md#acceptance-criteria); a criterion without ID, or a missing work-item identifier needed to form it (neither configured nor supplied), blocks readiness. Vague intentions alone do not pass. A removed criterion cannot cover a current rule; an explicitly required negative behavior needs an active criterion, without reusing a removed ID.
- Material quality constraints (such as accessibility, performance, integrity, availability and compatibility) are observable and covered where applicable.
- Material contradictions between desired behavior and applicable sources are resolved or identified as intentional changes.
- Architectural feasibility, dependencies and relevant legal/security risks are sufficiently understood; no unresolved material constraint forces guessing.
- Remaining uncertainties are nonblocking, described with impact and owner/next action when known.

Otherwise BLOCKED for the requested scope, including during interviews. Identify missing decisions, impact and resolution/owner if known; never recommend partial advancement. Never promote an unapproved assumption to an accepted rule. A prerequisite explicitly accepted by the user can be recorded as a dependency only if the remaining functional specification is coherent without guessing; downstream execution must still respect it.

Readiness concerns functional refinement only. Publication status, implementation readiness, design approval and test execution are separate.

Unspecified observable cross-operation failure outcomes may be material decisions when the evidence establishes independent failure or an unresolved outcome. Do not invent independent failures or ask for a policy already implied by an explicit consistency invariant; retain that invariant as a criterion. Justify non-testable prerequisites; surface undefined material behavior and consequential nonblocking uncertainties. No response to the examples means BLOCKED: do not publish a refined description or advance readiness. Refinement is not implementation authorization or compliance proof. Every active criterion keeps its stable ID and explicit criticality, including after partial reapproval.
