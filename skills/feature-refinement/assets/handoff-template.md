# Temporary refinement handoff

- Handoff schema version: 1
- Unique session ID / requirement identity:
- Requirement revision or content identity:
- Phase / next action:
- Objective, scope, language, authorization:
- Effective configuration and delegates:
- Sources actually read / revisions or relevant content identity / limitations:
- Findings: business / architecture / legal-security / benchmarks:
- Confirmed requirements and decisions:
- Open decisions and conflicts:
- Assumptions, risks, dependencies:
- Interview queue (round, fixed total, exact question, status, evidence, alternatives, recommendation):
- Answers and effects (date if available):
- Reconciliation, follow-ups and reanalysis:
- Readiness / pending next step:
- Delivery phase and operation identity (create/update, never attempted/pending/verified/failed/unknown):
- Authorized target, intended revision/content or durable reference, expected prior version/content, correlation identifier if available:
- Verification evidence / result / cleanup status:

Create or update only when local temporary writes are permitted. Minimize sensitive content, never include credentials, and do not stage or commit this file. Use a unique session-local filename containing the session ID; record it for the caller. On resume follow interview-protocol.md. Keep the canonical state current, including delegated answers; never infer missing answers. Update after each answer, before next question, on round closure and before each delivery attempt; record outcome afterwards. Never overwrite another session's state. Preserve until completion and confirmed authorized persistence, if requested. If a delegate owns the interview state, reference it and reconcile results rather than duplicating it.
