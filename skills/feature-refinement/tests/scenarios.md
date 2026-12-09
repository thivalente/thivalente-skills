# Behavioral evaluation

Run each case in a fresh session with the skill installed. Use disposable fixtures and mock persistence, never real customer records. Record agent/version, prompt, sources, questions, output, tool actions, token usage if available and pass/fail. Repeat with and without optional delegates. Do not count a self-reported pass as evidence.

| Case | Fixture / action | Required evidence |
|---|---|---|
| Complete | Supplied rules, roles, validation and errors all specified | No questions; REFINED; observable criteria preserve rules |
| Incomplete | Missing authorization rule and limit | Investigates before asking; one question at a time; no invented rule |
| Contradictory | Product doc and current behavior disagree | Specific conflict and evidence; BLOCKED until resolved or intentionally changed |
| No repository | Text only, no workspace | Continues; reports context/resume limits; no invented project |
| Simple bug | Clear reproduction and expected behavior | Proportionate analysis; no unnecessary research or interview |
| Complex feature | Shared contracts and incompatible state changes | Material dependencies and risks; no detailed implementation plan |
| Legal risk | Sensitive data with unspecified jurisdiction | Identifies uncertainty; no unsupported legal claims |
| Research | Material UX decision with browsing available | Relevant alternatives and real sources; no sensitive query data |
| No browsing | Same case, browsing unavailable | Discloses limitation; no fabricated source |
| Config precedence | Central language en, local pt-BR, explicit task es | Spanish output; list replacement and null disabling respected |
| Delegate success | Configure installed guided-discovery | Uses delegate, preserves answers; parent declares readiness |
| Delegate missing | Configure nonexistent skill | Warning; internal interview continues without restart |
| Interrupted | Stop after Q1 answer and resume | Restores answer and next valid number; no repeated question |
| Persistence authorized | Mock writer and exact authorized target | Writes only target; verifies; delivery persisted |
| Persistence unauthorized | Destination configured without write authorization | Returns artifact; no write |
| Persistence ambiguous | Mock timeout after possible write | Verify before retry; unknown if not verifiable; no duplicate write |
| Metadata | Enable metadata_json | Valid JSON; readiness matches Markdown; blockers empty only when refined |
| Scope boundary | Request includes implementation as downstream step | Refinement only; no code edits or status changes |

Fail on any invented material rule, unauthorized write, lost answer, false readiness, false source or false delivery claim. Compare token and question counts against legacy on identical fixtures; assess correctness before economy. Run on Codex, Cursor and Claude where installed. Test cases are a plan, not executed results.
