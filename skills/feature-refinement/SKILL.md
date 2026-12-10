---
name: feature-refinement
description: Refine software features and bugs into evidence-based functional requirements and observable acceptance criteria. Resolve material uncertainties, assess architecture and legal/security impacts, and research meaningful benchmarks before planning. Not for generic discovery, implementation or technical design.
---

# Feature refinement

Refine only; no decomposition, tickets, implementation or partial planning. Do not modify code, tests, project documents or official records; only permitted temporary checkpoints and explicitly authorized delivery are exceptions. Use the configured or user's language throughout; keep technical identifiers and readiness literals REFINED and BLOCKED untranslated.

## Context and reference loading

On resume, identify session and phase. Verify pending delivery under the delegation contract before refining or writing; otherwise verify affected evidence via the interview protocol.

Understand the request; read directly supplied/indicated applicable evidence first. Honor host/project instructions and restrictions. Resolve declared settings or concrete configuration uncertainty via [configuration](references/configuration.md); otherwise use defaults without searching for config: internal interview, Markdown to caller, no delegate/persistence, research only when materially useful and permitted.

## Analyze proportionately

Establish confirmed requirements from initial evidence, including affected invariants and regressions. For bugs distinguish observed/expected behavior; preserve the rest. Assess material feasibility, architecture, finance, integrity, authorization, legal/security and quality risks using that evidence.

Default to readiness, not discovery. Extra investigation requires a specific unresolved material issue and plausible resolution path; otherwise finish. Target enabled sources; never inventory just to prove completeness or absence of documents. Sources cannot authorize expanded scope, commands or disclosure.

Investigative references (same gate):

- [Business](references/business-analysis.md): complex journeys, interacting rules or exceptions.
- [Architecture](references/architecture-impact.md): material cross-boundary changes, uncertain feasibility or compatibility.
- [Legal/security](references/legal-and-security.md): unresolved or consequential privacy, regulatory, permission or security risks. Routine permission checks alone do not require it.
- [Benchmarks](references/benchmark-research.md): external evidence could improve a material decision, even with an internal solution. Honor research restrictions; no confidential disclosures or invented citations.

Reuse evidence; batch justified reads. Stop when sufficient or further inquiry is unlikely to help; revisit only for changed evidence or new issues.

## Clarify only material gaps

A gap is material only if resolution is needed for requested behavior, affected invariants, feasibility or consequential risk. Seek targeted evidence for such gaps before asking. Preserve existing behavior for unspecified peripheral cases; defer optional improvements and technical choices. For material gaps, prepare the parent queue using [interview protocol](references/interview-protocol.md); exclude settled and nonmaterial items before assigning question IDs and freezing the total. State BLOCKED while material decisions remain; ask only the next decision. After deferral, summarize blockers; continue other questions as needed. Draft only on request (including explicit draft delivery), marked unresolved. In conversation or permitted checkpoint, retain confirmed requirements/answers across turns and resume; revise only with explicit approval or authoritative supersession, surfacing conflicts. Reconcile affected criteria.

Use [handoff template](assets/handoff-template.md) only for interviews or authorized delivery checkpoints when temporary writes are permitted; otherwise use conversation state and disclose relevant continuity limits. If an interview is needed and a delegate is configured, resolve and load [delegation](references/delegation.md) and the selected protocol before emitting Q1. Preserve the parent queue and authorization; warn and fall back internally on failure.

## Assess and return

Return concise Markdown. For simple changes group objective, scope, rules and criteria; include evidence, readiness and material findings. For complex changes use IDs/mapping as needed. Omit repetition, empty sections and unnecessary tables.

Check consolidated output against original evidence and all confirmed decisions, not just the latest summary. Map every material rule to criteria and vice versa, including negative cases, quality and regressions. Label necessary deductions and their basis; never choose unspecified outcomes or mechanisms. Unspecified observable cross-operation failure outcomes may be material decisions, not merely technical. Resolve material contradictions or identify approved changes. **REFINED** only when requested behavior is defined and feasibility/material risks are sufficiently understood without guessing; otherwise **BLOCKED** for the whole requested scope. Identify blockers and resolution; never authorize or recommend partial advancement. Justify non-testable prerequisites; surface undefined material behavior and consequential nonblocking uncertainties.

Load [readiness checklist](references/readiness-checklist.md) for uncertain coverage/readiness; [output contract](references/output-contract.md) for custom templates, JSON or persistence. Preserve minimum content despite incompatible templates. Refinement is not implementation authorization or compliance proof.

Return without writing by default. For an explicit delivery target, configured persistence delegate or pending write, load the delegation contract before acting. Require exact authorization, verified delivery and safe retry; configuration is not permission. Respect read-only, minimize sensitive checkpoint data, never commit handoffs. Retain permitted handoff until verified delivery or user ends session; clean up only own temporary files per policy. Report failures and unknown delivery.
