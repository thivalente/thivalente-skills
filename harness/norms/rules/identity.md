# Identity and requirements

> Loaded by owners that create or compare criteria and requirements.

Canonical unit identity: provider, project/repository and the item's exact identifier, plus unit when needed. Do not compare only digits or branch names. The local criterion ID is `AC-<key>-<sequence>`; the key is the complete identifier encoded without loss, unless an extraction explicitly configured by the project. Its canonical reference includes project and work item, preventing collisions across projects. Existing IDs are not migrated for aesthetics. A subtask references the parent's IDs and origin; it does not renumber or copy shared criteria.

The handoff keeps the original requirements revision and a working representation. Mechanical normalization of line endings, presentation spaces and numbering does not prove semantic equivalence. Store a hash of the normalized text and a snapshot of the relevant criteria/decisions. A presentation-only difference may be classified and recorded without a new approval; a substantive textual change requires impact judgment, not automatic approval or automatic invalidation.
