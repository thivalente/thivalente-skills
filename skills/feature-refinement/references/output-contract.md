# Output contract

Return concise Markdown proportional to the requirement, with the following information when applicable:

- Title/reference, context and objective.
- Scope and exclusions.
- Confirmed functional requirements and business rules; preserve existing behavior explicitly where important.
- Observable acceptance criteria, including relevant negative cases.
- Dependencies, architectural impacts, legal/security risks, accepted assumptions and unresolved items.
- Evidence and benchmark references, including limitations.
- Readiness: REFINED or BLOCKED; blockers and next action.
- Integration warnings and delivery status if applicable.

A configured template may change headings or ordering, but must not omit material requirements or readiness. Do not duplicate the full conversation. Keep proposed decisions separate from accepted ones.

If metadata_json is enabled, provide a separate valid JSON object (not a replacement for Markdown). Suggested v1 shape:

```json
{
  "schema_version": 1,
  "readiness": "REFINED",
  "blockers": [],
  "warnings": [],
  "delivery": "returned"
}
```

readiness: REFINED or BLOCKED. blockers: array of short strings explaining material unresolved decisions (empty for REFINED). warnings: array of short strings for limitations or integration failures. delivery: returned, persisted, failed, or unknown. Use persisted only after verifying the exact authorized write; failed for confirmed unsuccessful attempted write; unknown if outcome cannot be verified; returned if no write attempted. Update metadata after delivery and return it to the caller. No JSON required by default. The caller may store it separately; do not force it into a tracker description.
