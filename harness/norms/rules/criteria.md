# Acceptance criteria

> From ACCEPTANCE-CRITERIA. Loaded by the `refinement` and `spec` owners. Coverage matrix: [coverage.md](coverage.md).

Global norm (D-90). It applies to any project; local values live in project configuration.

## 1. Source of truth

The card body in the work-item provider is the source of truth for requirements, acceptance criteria and behavior examples. The process does not generate scenario files (for example, `.feature`). Missing required information (a card without a verifiable identifier, a criterion without an ID) blocks progress; never divert to another procedure.

## 2. Acceptance criterion

Each criterion is an observable assertion with:

- **Stable ID** `AC-<key>-<seq>`: by default, `<key>` is the work item's complete identifier encoded with UTF-8 percent-encoding, without loss. The project may configure an explicit extraction that preserves existing IDs; no global rule extracts digits only. `<seq>` has at least three digits, starting at `001`. Canonical identity includes provider, project/repository and item, plus the local ID; equals across projects do not collide. A subtask references the parent's criterion and origin without renumbering.
- **Criticality:** `critical`, `normal` or `optional`.
- **Approved behavior examples**, under the applicable criteria, in natural language: condition or given, action and observable result. Cover the main flow and exceptions, limits and regressions relevant to the risk, without a fixed quantity or mandatory BDD format.

Before finishing refinement, present the relevant examples in a short block for human approval, correction or addition. An undefined material result returns to discovery; do not invent. Reuse an explicit approval already recorded for the same content and revision; a material change invalidates only the affected scope. Absence of a reply or write authorization does not approve behavior. Follow EXECUTION's human intervention and publication; do not release Ready without a valid approval.

The ID is never renumbered or reused. A changed criterion keeps the ID; a discarded criterion is marked `removed`, with the reason; a new criterion receives the next number. The test level is not defined in refinement: it comes from technical planning.

A removed criterion is historical, not evidence or coverage of a current obligation. If the decision removes a behavior and requires its opposite (for example, do not send a notification), that negative rule needs an active criterion. Honor the explicit removal of the old ID and create the next free ID for the new obligation; do not map a current rule only to a removed line.

## 3. Lifecycle

| Moment | Responsibility |
|---|---|
| Refinement (global skill `feature-refinement`) | Creates the criteria, IDs and criticality, in the card body |
| Visual approval | Incorporates into the card the criteria created, changed or removed by an approved experience change |
| Decomposition | Distributes criteria among subtasks; every criterion is assigned to at least one, and each subtask lists the IDs it owns |
| Technical planning | Consolidates contracts, defines the test level of each criterion and opens the coverage matrix |
| Implementation and tests | Cite the ID in the test name or a comment and fill the matrix |
| Review | Checks criteria, matrix and evidence by ID |
| Final PR | Matrix summary in the description; the working matrix stays in the handoff |

## 6. Prior material

Scenario files and ID citations from before the process remain only until the old process is discontinued; planned removal is in the open questions of `DECISIONS.md`. They are not created, edited or used as a source in this process.

## 7. Review and distribution

Apply `EXECUTION.md`: requirements snapshot/hash, material-change classification, evidence validity and identified local installation. Formatting does not automatically invalidate approval; changing a stable ID does not waive checking the current wording. Local project norms contain only values and particulars.
