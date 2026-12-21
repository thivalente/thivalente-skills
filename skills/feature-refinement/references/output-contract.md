# Output contract

Return concise Markdown proportional to the requirement. Combine applicable content for simple changes; omit empty or immaterial sections, redundant rule/criterion restatements and unnecessary tables. Cover:

- Title/reference, context and objective.
- Scope and exclusions.
- Confirmed functional requirements, business rules and material quality constraints.
- Observable acceptance criteria covering each material requirement and decision, including negative cases and affected behavior to preserve. Every criterion carries the identifier, criticality and, when needed, examples defined in [Acceptance criteria](#acceptance-criteria); criteria are never merged into untagged prose.
- Dependencies, architectural impacts, legal/security risks, accepted assumptions and unresolved items.
- Evidence and benchmark references, including limitations.
- Readiness: REFINED or BLOCKED for the entire scope; blockers and resolution, never partial advancement.

The list describes a consolidated result, not an interview response. While BLOCKED, return concise blockers/questions unless a draft is requested; retain all confirmed requirements in authorized state. A configured template may change headings or ordering but not omit material content or readiness. If a template omits required content, supplement it or use the default and explain the incompatibility. Separate proposed from accepted decisions. Do not duplicate the conversation.

## Acceptance criteria

Each criterion is one identifiable, observable statement:

- ID `AC-<key>-<seq>`: default key is the complete verified work-item identifier encoded with UTF-8 percent encoding, without dropping letters or digits. A project may configure `criteria.key_pattern`, an anchored regex with a named `key` group, to preserve its existing local IDs. `<seq>` has at least three digits starting at `001`. Canonical identity includes provider, repository/project and exact item plus local criterion ID; identical local IDs across projects do not collide. If the item identifier is absent, return BLOCKED; do not invent it. A subtask references parent criterion IDs and their canonical origin, never renumbers shared criteria.
- Criticality: `critical`, `normal` or `optional`, with the reason for `critical`.
- Observable behavior statement; add the approved relevant behavior examples directly below their criteria in natural language: condition/data, action and observable result. Select main flow and risk-relevant negative, boundary and regression cases; no fixed count or mandatory Gherkin. No separate scenario files.
- Stability: an ID is never renumbered or reused. When refining a card that already has criteria, keep existing IDs for unchanged criteria, keep changed ones with the same ID, append new ones at the end of the sequence, and mark dropped ones `removed` with the reason.
- A removed criterion is a tombstone, never active coverage. If a change retires a behavior and requires its opposite (for example, send no notification), add an active observable criterion for that negative obligation with the next unused ID. Do not map a current rule only to a removed ID, even if the caller limits unrelated changes.
- Test level is not decided here; it belongs to technical planning.

The consolidated result must contain this list so that delivery to the work item carries it in the description.

If metadata_json is enabled, provide valid JSON refinement metadata separately from Markdown:

```json
{"schema_version":1,"readiness":"REFINED","blockers":[],"warnings":[]}
```

Readiness matches Markdown; blockers are short strings, empty for REFINED and nonempty for BLOCKED. Warnings describe investigation/configuration limitations. This content may be persisted with the Markdown if requested.

Return delivery status and integration warnings to the caller after the operation, as a separate receipt (JSON if metadata_json is enabled):

```json
{"delivery":"returned","destination":null,"operation":null,"evidence":null,"warnings":[]}
```

Delivery is returned (no write attempted), persisted (verified exact authorized write), failed (confirmed unsuccessful attempt), or unknown (unverified outcome). Include actual target, create/update, record ID/version if available, and verification evidence when attempted; never include credentials. Do not rewrite the persisted artifact solely to record its delivery. Report integration failure even if metadata_json is disabled.

Preserve minimum content despite incompatible templates. Omit repetition, empty sections and unnecessary tables.
