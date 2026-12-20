# Harness core rules

> Loaded by every activity. Each activity also loads only the files listed for it in [load-map.json](load-map.json); the section index is [EXECUTION.md](../EXECUTION.md).

Global norm. Project settings supply values, paths, commands, providers and limits. There is a single flow; a missing required datum blocks the corresponding capability. The kernel does not assume a stack, a card prefix, an AI tool or a permanent machine.

## Authority and authorization

The card is the authority for requirements, priority and human decisions; Git is the authority for code and branches; the PR provider confirms integration. The **published checkpoint is the only authority for phase, stage, completions, approvals and gate references** of the delivery and allows continuing in another session or machine. The coordinator's local SQLite journal (D-64, partly replaced by D-67; implemented in R2, in force only from the R2 package installation) stores only operations, attempts, processes, reservations and operational budget, bound to the identity and revision of the checkpoint; it does not store a phase or stage that could advance on its own. Handoff explains decisions and references evidence; an owner's internal checklist details stage work. Neither is a state machine, and the next action they display is informative, derived from the runtime.

## Execution modes

Selecting a delivery for development authorizes planning, contracts, checklist, implementation, permitted tests, corrections within the limit, including the minimum correction of preexisting technical blockers needed to validate the delivery, review and technical transitions in scope. Closing a stage does not create a human approval. The user intervenes on material product gaps, approval of the functional refinement examples, visual experience, material change, critical exception, unresolved risk, operation outside permission and integrated functional acceptance. An exhausted attempt limit blocks the unit, preserving independents. Do not renew the budget merely by changing session.

## Stops

Only these stops are legitimate, and each is recorded with reason, return phase/activity and evidence, as in Board flow and queues: (1) material product gap, visual experience or material change; (2) critical exception or unresolved risk; (3) operation outside permission, a resource without verifiable isolation, a mandatory test the tool is not authorized to run, a capability without an owner bound by the project (decomposition and Ready until the project binds those owners) or an action that requires a human decision (selection to Todo, merge, installation, authorized resume); (4) exhausted technical limit; (5) integrated functional acceptance; (6) completion of the delivery by the runtime. Finishing a stage is not a stop: the owner closes its activity and the flow reconsults the runtime route. Owner, command, wrapper or handoff do not declare `stop` on their own nor name the "next skill to call"; the next activity comes only from the runtime decision. Successful tool exit, a final reply or exit zero do not mean the delivery is complete. User cancellation and denied permission are not transient errors: they do not resume by themselves and do not authorize switching tools to bypass the denial.

Tool authorization is distinct from technical approval. Production, access to secrets, destructive operation and execution on a shared resource require the corresponding permission and protection. A reviewing agent does not correct its own review; the executor corrects and resubmits affected evidence.
