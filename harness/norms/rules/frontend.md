# Visual approval record

> Loaded by the `frontend` owner, with [visual.md](visual.md).

## Identity and requirements

Visual approval records item/project, human-decision identity, date, commit/base, requirements revision, pertinent snapshot, scope and gates. Whenever `visual.status=approved`, including in development/done, these are required: `decision={kind:human,by,at,reference}`, `commit`, `base`, `requirements={revision,snapshot}`, non-empty `scope` and `gates=[{name,result:passed,evidence:[{path,hash}]}]`. Commits are full SHAs, revision/hash are SHA-256 and `at` is an identifiable date/time. Entry checks ancestry, snapshot and artifact hashes at the published checkpoint commit, plus existence of the decision reference on the card. Those mechanical checks do not interpret human will: the record must keep the explicit content of the approval, attributed to the user, and its scope. A criterion keeps its ID when the text changes, but evidence must match its current revision. Check remote authority at entry, resume, before publishing and when there is a change signal; do not reread on every command nor trust a local copy indefinitely.
