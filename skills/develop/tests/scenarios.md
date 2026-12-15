# Develop chaining scenarios

Expectations for `executeDevelop` / `runDevelopCommand` (the real entry path) in scenarios 1-20, and for the agent following this skill in scenarios 21-27. Simulated owners only. Routing-only tests are not sufficient.

1. Card without `AC-…` or `REFINED` → first activity `refinement`, then preparation and mocked frontend until `human_visual_approval`.
2. Previously `REFINED` card → skip refinement.
3. `BLOCKED` without a recorded question invokes refinement; the owner identifies and records the material gap, then publication and confirmation precede human waiting. No frontend starts.
4. No visual impact → decomposition + Ready, no frontend owner.
5. Interrupt before frontend owner → persist; resume does not refine or prepare again.
6. Visual change request → frontend and gates run again; decomposition does not start.
7. Recorded human visual approval → decomposition then Ready then `wait_selection`.
8. Interrupt after decomposition → checkpoint has `decomposition`; resume does not decompose again.
9. New session via `discoverEntry` recovers `decomposition` from the same checkpoint.
10. Ready, not selected → `wait_selection`; no `development`.
11. Missing handlers → `outcome=invoke` for the current owner (agent executes, then re-enters the same command).
12. No infinite loop, no auto visual approval, no automatic Todo from Ready.
13. Resume development at backend, E2E or manual with approved/nonvisual UI: invoke the recorded stage, never spec because an approval exists.
14. Pending intervention in Analysis or development: remain waiting in the review status for that phase, preserving the checkpoint and return activity.
15. Before a branch: recover the same state from the card; a sufficient attributed response resumes refinement even if the prior readiness text is still BLOCKED.
16. Awaiting Merge: reconcile publication and confirmed integrations; a correction returns to the affected stage, and integrated acceptance does not repeat merge.
17. Requirements changed: invoke project for impact reconciliation; do not erase independent checkpoints or approvals.
18. Todo without readiness evidence: block development. Ten status names/IDs must exist; explicit application confirms each transition and reconciles uncertain results.
19. Local-only, failed or uncertain checkpoint publication: no transition to review; another clone must recover the question before the column changes.
20. A recovered phase or `selected=true` cannot move an incompatible status or replace Ready → Todo. Awaiting Merge returns for correction only with the current stage's blocked checkpoint and evidence.

Agent-level scenarios (assisted mode; the minimum gate: continuation, legitimate human stop, uncertain publication). Not executable by the runtime tests; they need a model run against the skill text.

21. Continuation: the entry returns `invoke` for an activity. The agent executes that activity, closes it by the EXECUTION contract and runs the same entry command again. It does not choose the following activity, name a "next skill" or end its turn declaring a stop because the activity finished.
22. Legitimate human stop: the entry returns `waiting` with `human_visual_approval`, `human_selection` or `human_intervention`. The agent reports the wait and the pending decision and does not decompose, move to Ready or start development. For `invoke` it does not stop.
23. Uncertain publication: closing an activity leaves the checkpoint local-only, or the publication result is uncertain. The activity is not recorded as concluded, no review transition or human wait is released, and the destination is queried before any write is repeated.
24. Session end: the agent promises no automatic continuity, claims, process control or operational budget; after an interruption the same `/develop <CARD>` resumes from the published checkpoint.
25. Entry blocked (invalid identity, package, board mapping or checkpoint): the agent reports the blocker, creates no branch and writes nothing remotely.
26. Owner `null` for `ready` or `decomposition`: the entry returns `stopped` without an owner. The agent reports the missing capability and does not improvise decomposition or Ready.
27. Closure: the agent requests the transition through `develop.close`, concludes the stage only on `closed`, never writes the checkpoint itself, and on `uncertain` or `diverged` queries the destination before any repetition (extends 23).
