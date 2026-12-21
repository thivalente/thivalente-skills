# Business analysis

Assess only aspects relevant to the requested change; preserve peripheral behavior. Keep material findings.

- Objective, user value, actors, roles, triggering events, existing pain and desired observable outcome.
- Scope and exclusions; distinguish new behavior, existing behavior to preserve and unrelated improvements.
- Main, alternate, empty, failure and recovery journeys; state transitions and permitted operations.
- Business invariants, required/optional data, defaults, limits, validation, permissions, ownership, timing, calculations and side effects.
- Observable interaction or API behavior where meaningful: input, outcome, errors, retries, duplicate requests and concurrency where relevant. For an existing journey, compare the affected interaction with its current screen or a relevant project reference; identify material constraints to preserve and approved changes, not just reuse of visual components. Do not design final layouts, HTTP schemas or technical contracts.
- Dependencies, affected users, compatibility and operational impacts; identify scope boundaries, not separate work items.
- For bugs, distinguish observed behavior from expected behavior, reproduction conditions and evidence; do not invent root cause.

Use compact state or validation matrices only where they clarify complex rules. Acceptance criteria must describe a condition, action and observable result, including material negative cases. Ground criteria in evidence or labeled necessary invariants; do not prescribe unspecified outcomes or treat proposals as approved.

Identify material quality constraints and existing behavior at risk of regression; express both as observable acceptance conditions when applicable. Do not invent numeric targets or require an exhaustive regression inventory for trivial changes.

## Existing user journey

Load also for complex journeys, interacting rules or exceptions.

For changes to an existing user journey, identify the affected interactions to preserve from concrete project evidence: where the action applies, its priority among other actions, confirmation, feedback and continuation when material. Distinguish approved behavior changes from existing interaction constraints; missing layout detail is not permission to redesign. Express material preservation requirements as observable acceptance conditions with source references, without prescribing implementation or inventing an unapproved design. Reuse the same evidence during implementation and review; do not inventory unrelated screens.
