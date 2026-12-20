# Board flow and queues

> Loaded by owners that apply status transitions. Human holds: [hold.md](hold.md).

One card project, two Kanban views filtered by status, without duplicating items or creating a second state machine. Column names below are the default board contract; the kernel uses concepts and IDs mapped by the project.

| View | Columns in order (only these) |
|---|---|
| Preparation | Backlog → To Analyze → Analysis → Analysis Review → Ready |
| Development | Todo → In Progress → Human Review → Awaiting Merge → Done |

| Status | Meaning |
|---|---|
| Backlog | Demand not yet selected for preparation. |
| To Analyze | Selected by a human, waiting for preparation capacity; prioritized queue. |
| Analysis | Refinement, mocked frontend when applicable, adjustments and decomposition in progress. |
| Analysis Review | Preparation waiting for a reply, decision, approval of functional examples or human visual approval; not active execution. |
| Ready | Preparation complete, readiness criteria and gates satisfied; waiting for human selection for development. |
| Todo | Selected by a human for development; prioritized queue. |
| In Progress | Technical planning, implementation, tests, corrections and technical review in progress. |
| Human Review | Development waiting for material human intervention, exception, risk, exhausted limit or integrated acceptance. |
| Awaiting Merge | Eligible unit waiting for manual/serialized integration according to gates and permissions; not equivalent to Done. |
| Done | Required integration and validations complete, including integrated acceptance when applicable. |

Normal transitions: a human selects Backlog → To Analyze and Ready → Todo. Harness assumes To Analyze → Analysis and Todo → In Progress when authorized, eligible and with capacity. Analysis ↔ Analysis Review and In Progress ↔ Human Review are conditional transitions managed by Harness; before waiting, record the hold, return phase/activity and evidence on the checkpoint or the card's authoritative record when there is not yet a branch. A sufficient reply resumes the activity of the same phase automatically (or on the next invocation if offline); feedback that asks for adjustments also resumes the phase, without marking approval. Visual approval is not required for cards without visual impact. Analysis → Ready only after every readiness requirement, including decomposition when needed. In Progress → Awaiting Merge only with the relevant gates/reviews satisfied; Awaiting Merge → Done only after integration and required validations. If integration requires a correction, resume In Progress; if it requires a human decision, Human Review, preserving the checkpoint and reassessing eligibility before returning to the queue. Integrated acceptance after integration, when applicable, may require Human Review before Done, without repeating a confirmed merge. Exceptional recovery/reapproval cases follow existing norms and keep the origin phase.

The human orders To Analyze and Todo independently by hand. Harness chooses the first eligible item in each queue's order, respecting capacity, dependencies and shared resources; blocked items do not prevent independents. Do not choose arbitrarily from Backlog or Ready. Reliable reading of manual order via API must be proven before automatic selection; do not infer priority from returned order without proof. Until validated automatic selection exists, /develop <CARD> is an explicit human invocation, which authorizes preparing a named card (including explicit selection from Backlog, recording To Analyze before Analysis) or resuming existing work; Ready still requires human selection to Todo before development. Entry must not skip preparation by finding Todo without valid evidence. Do not move legacy cards automatically to regularize the board.

Analysis Review preserves phase=analysis; Human Review preserves phase=development; To Analyze/Todo are queues, not new technical phases. Configuration must map the ten statuses, preserving existing IDs. Adoption requires updating consumers, validating transitions and resume-by-phase, proving queue priority and distributing a verified package; until that is demonstrated, do not claim operational support for the new statuses or enable automatic selection.

A recovered phase does not authorize a transition incompatible with the current status nor replace the Ready → Todo selection. In Progress allows resuming proven development, not starting a Ready checkpoint. Before moving to human review, existing persistence/publication must finish and entry must recover and check the hold at the authoritative source; a local-only file or failed/uncertain publication does not release the column. `BLOCKED` without a structured hold calls the refinement owner to identify and record the question before waiting. A technical correction in Awaiting Merge returns to the current stage only with its checkpoint `status=blocked` and non-empty evidence, without reusing proof from another stage; without that proof, reconcile the publication. Post-merge acceptance and administrative completion of the aggregate preserve confirmed integrations.
