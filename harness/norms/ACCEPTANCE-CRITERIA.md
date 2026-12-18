# Acceptance criteria, traceability and coverage matrix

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

## 4. Coverage matrix

Links each criterion to the evidence that proves it. Columns: **Criterion ID**, **Criterion**, **Criticality**, **Coverage** (what the evidence proves), **Type** (unit/application test, interface, end-to-end, `manual`, `accepted_gap`, `not_applicable`), **Evidence** (path and test name, command or report), **Status**, **Justification**.

Status: `covered`, `accepted_gap`, `blocking_gap`, `execution_pending` (artifact created and compilable, execution still pending on the authorized executor; not a passed test) and `not_applicable`.

Blocking rules:

1. `blocking_gap` prevents progress until it is treated.
2. A `critical` criterion without an automated test and without an explicitly approved exception is `blocking_gap`.
3. `critical` without an automated test, including with `manual` verification, remains `blocking_gap` until an explicit human approval that identifies criterion, revision and accepted gap. A justification written by the agent never grants that exception.
4. A `normal` criterion without coverage requires a justification. An `optional` criterion may stay `accepted_gap` with a minimal justification.
5. Reasonable evidence per criterion is required, not one test per example line. Behavior better covered in another layer must be explicit.
6. `covered` only with evidence of a passed execution or a completed human verification that proves, literally and directly, the criterion's central assertion at the current revision. A created or compilable test is not equivalent to executed or passed. A test that "passes nearby", partial proof, architectural inference, deferred proof or a test without an explicit assertion is not enough.
7. A new or materially changed interface interaction requires an end-to-end test directly related to the criterion, implemented and executed successfully before manual QA. Reuse an existing test that covers the visible action and result; unit and component tests do not replace that execution. Without interaction impact, record a grounded N/A. Absence, simulated execution or stale evidence blocks readiness; exception only by explicit human decision under EXECUTION.
8. Evidence is proportional to the behavior and the current revision: interface in execution with capture or trace and a pertinent assertion, integration with a real flow, backend/API/persistence with an appropriate test, scripts with execution and produced state. A visual demonstration with mocks does not prove integration. Record origin, scope, revision and a verifiable reference; the reviewer evaluates sufficiency and may reuse valid evidence.

The matrix does not create test requirements: layer and type come from technical planning and the project. Validation that belongs to a later stage is recorded as future coverage without blocking the current stage, but never as `covered`.

## 5. Global × project boundary

Global: this document and the `feature-refinement` skill. Project: where handoff and matrix live, the ID citation syntax in tests, validation commands and the gates that consume the matrix. No rule here depends on a specific language, framework or provider.

## 6. Prior material

Scenario files and ID citations from before the process remain only until the old process is discontinued; planned removal is in the open questions of `DECISIONS.md`. They are not created, edited or used as a source in this process.

## 7. Review and distribution

Apply `EXECUTION.md`: requirements snapshot/hash, material-change classification, evidence validity and identified local installation. Formatting does not automatically invalidate approval; changing a stable ID does not waive checking the current wording. Local project norms contain only values and particulars.
