# End-to-end tests

> Loaded by the `e2e` owner. The `e2e` gate is run by `closeStage` at closure (tools/gates.mjs); configuration contract: [reference/code-contracts.md](reference/code-contracts.md).

## Execution modes

Before sending a delivery to manual tests, new or materially changed interface interactions require a direct end-to-end test, executed successfully and bound to the criterion and revision. The same valid execution may be reused; mocked Analysis evidence does not prove real integration. Evidence is proportional to the kind of change and verifiable at the current revision. Missing execution or an unauthorized environment blocks validation. A mandatory end-to-end test cannot be waived, by an agent or by a human decision: until it executes and passes, the `e2e` stage does not close. N/A applies only when the project configures no `e2e` gate and the checkpoint already records a visual N/A (no interface), approved before Ready; a justification written at closure is not enough.
