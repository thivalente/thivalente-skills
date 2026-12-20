# Test states and execution

> Gates are run by `closeStage` at closure, through the package executor and `tools/test-run.mjs`; configuration and report contract: [reference/code-contracts.md](reference/code-contracts.md).

## Execution modes

A reproducible defect requires evidence of an assertion failure related to the behavior before the fix and a pass of the same test afterwards, with verifiable identity, revision and inputs. Infrastructure failure, compilation, timeout, missing or skipped test does not prove RED. The RED run is diagnostic and never passes a gate. Changing the test or relevant inputs invalidates the comparison; absence of proof follows the limits and exceptions of this norm.

## Quality and tests

Distinct states: created, compilable, executed, passed and pending. `covered` requires direct and sufficient evidence of a passed execution or a truly completed human verification, according to the acceptance norm; a written/compilable test is not passed. A critical criterion without an automated test is `blocking_gap` until an explicit human exception that identifies criterion, revision and gap. An agent's justification does not grant an exception.

Run authorized tests by impact and expand when needed. A periodic full suite complements directed validation, with regression recovery. The mandatory test is run by the project executor and produces a receipt; **it is not transferred to the human as routine**, and a pending mandatory test remains blocking. A deterministic executor allows a long command without an LLM waiting: `tools/test-run.mjs` (implemented in R2, in the package) decides the verdict of one run (test counts, required titles, timeout, cancellation; `no_tests`, failure, timeout, cancellation and pending never pass). The receipt bound to inputs, the baseline, scope and invalidation of only the affected belong to the project's gate script, which uses that verdict. Existing builds, validators and suites are preserved.
