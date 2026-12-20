# Coverage matrix

> From ACCEPTANCE-CRITERIA §4. Loaded by owners that fill or check the coverage matrix.

Links each criterion to the evidence that proves it. Columns: **Criterion ID**, **Criterion**, **Criticality**, **Coverage** (what the evidence proves), **Type** (unit/application test, interface, end-to-end, `manual`, `accepted_gap`, `not_applicable`), **Evidence** (path and test name, command or report), **Status**, **Justification**.

Status: `covered`, `accepted_gap`, `blocking_gap`, `execution_pending` (artifact created and compilable, execution still pending on the authorized executor; not a passed test) and `not_applicable`.

Blocking rules:

1. `blocking_gap` prevents progress until it is treated.
2. A `critical` criterion without an automated test and without an explicitly approved exception is `blocking_gap`.
3. `critical` without an automated test, including with `manual` verification, remains `blocking_gap` until an explicit human approval that identifies criterion, revision and accepted gap. A justification written by the agent never grants that exception.
4. A `normal` criterion without coverage requires a justification. An `optional` criterion may stay `accepted_gap` with a minimal justification.
5. Reasonable evidence per criterion is required, not one test per example line. Behavior better covered in another layer must be explicit.
6. `covered` only with evidence of a passed execution or a completed human verification that proves, literally and directly, the criterion's central assertion at the current revision. A created or compilable test is not equivalent to executed or passed. A test that "passes nearby", partial proof, architectural inference, deferred proof or a test without an explicit assertion is not enough.
7. A new or materially changed interface interaction requires an end-to-end test directly related to the criterion, implemented and executed successfully before manual QA. Reuse an existing test that covers the visible action and result; unit and component tests do not replace that execution. Without interaction impact, record a grounded N/A. Absence, simulated execution or stale evidence blocks readiness; a mandatory end-to-end test has no waiver (EXECUTION, gates enforced at closure).
8. Evidence is proportional to the behavior and the current revision: interface in execution with capture or trace and a pertinent assertion, integration with a real flow, backend/API/persistence with an appropriate test, scripts with execution and produced state. A visual demonstration with mocks does not prove integration. Record origin, scope, revision and a verifiable reference; the reviewer evaluates sufficiency and may reuse valid evidence.

The matrix does not create test requirements: layer and type come from technical planning and the project. Validation that belongs to a later stage is recorded as future coverage without blocking the current stage, but never as `covered`.
