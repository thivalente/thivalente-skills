# Harness execution and continuity

Index of the execution norm. Since H-007 its rules live in [rules/](rules/): every activity loads [rules/core.md](rules/core.md) plus only the files [rules/load-map.json](rules/load-map.json) lists for it; [rules/rule-map.json](rules/rule-map.json) gives each rule an ID and one source. A reference to a section of this norm resolves through this table. This file is not loaded by any activity.

| Section | Rules | File |
|---|---|---|
| Preamble | EX-001 | [core.md](rules/core.md) |
| Authority and authorization | EX-002 | [core.md](rules/core.md) |
| Execution modes | EX-003–EX-009 | [entry.md](rules/entry.md), [controlled.md](rules/controlled.md), [core.md](rules/core.md), [e2e.md](rules/e2e.md), [review.md](rules/review.md), [tests.md](rules/tests.md) |
| Stops | EX-010–EX-011 | [core.md](rules/core.md) |
| Board flow and queues | EX-012–EX-020 | [board.md](rules/board.md), [hold.md](rules/hold.md) |
| Integrable unit and Git | EX-021–EX-023 | [unit.md](rules/unit.md) |
| Reuse the approved frontend in decomposition | EX-024–EX-026 | [frontend-reuse.md](rules/frontend-reuse.md) |
| Installation and bootstrap | EX-027–EX-029 | [install.md](rules/install.md), [entry.md](rules/entry.md) |
| Identity and requirements | EX-030–EX-032 | [identity.md](rules/identity.md), [frontend.md](rules/frontend.md) |
| Single checkpoint | EX-033–EX-034 | [checkpoint.md](rules/checkpoint.md) |
| Parent acceptance with independent deliveries | EX-035–EX-037 | [aggregate.md](rules/aggregate.md) |
| Entry and recovery | EX-038–EX-044 | [entry.md](rules/entry.md), [controlled.md](rules/controlled.md) |
| Stage closure and persistence (single contract) | EX-045–EX-051 | [closure.md](rules/closure.md), [reference/code-contracts.md](rules/reference/code-contracts.md) |
| Limits and repetition | EX-052 | [correction.md](rules/correction.md) |
| Autonomous correction of technical blockers | EX-053–EX-054 | [correction.md](rules/correction.md) |
| Preexisting debt (D-50, D-51) | EX-055 | [correction.md](rules/correction.md) |
| Evidence | EX-056–EX-058 | [evidence.md](rules/evidence.md), [publish.md](rules/publish.md) |
| Quality and tests | EX-059–EX-069 | [tests.md](rules/tests.md), [reference/code-contracts.md](rules/reference/code-contracts.md), [review.md](rules/review.md) |
| Publication and security | EX-070–EX-073 | [publish.md](rules/publish.md) |
| Measurement and implementation limits | EX-074–EX-076 | [publish.md](rules/publish.md), [controlled.md](rules/controlled.md) |
| Accumulated publication scope | EX-077–EX-078 | [publish.md](rules/publish.md) |
