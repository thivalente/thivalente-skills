# Output contract

Return concise Markdown proportional to the requirement. Combine applicable content for simple changes; omit empty or immaterial sections, redundant rule/criterion restatements and unnecessary tables. Cover:

- Title/reference, context and objective.
- Scope and exclusions.
- Confirmed functional requirements, business rules and material quality constraints.
- Observable acceptance criteria covering each material requirement and decision, including negative cases and affected behavior to preserve. Use compact IDs/mapping for complex changes, direct grouping for simple ones.
- Dependencies, architectural impacts, legal/security risks, accepted assumptions and unresolved items.
- Evidence and benchmark references, including limitations.
- Readiness: REFINED or BLOCKED for the entire scope; blockers and resolution, never partial advancement.

The list describes a consolidated result, not an interview response. While BLOCKED, return concise blockers/questions unless a draft is requested; retain all confirmed requirements in authorized state. A configured template may change headings or ordering but not omit material content or readiness. If a template omits required content, supplement it or use the default and explain the incompatibility. Separate proposed from accepted decisions. Do not duplicate the conversation.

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
