---
name: feature-refinement
description: Refine software features and bugs into evidence-based functional requirements and observable acceptance criteria. Resolve material uncertainties, assess architecture and legal/security impacts, and research meaningful benchmarks before planning. Not for generic discovery, implementation or technical design.
---

# Feature refinement

Refine only; no decomposition, tickets, implementation or partial planning. Do not modify code, tests, project documents or official records; only permitted temporary checkpoints and explicitly authorized delivery are exceptions. Use the configured or user's language throughout; preserve technical identifiers.

## Context and reference loading

On resume, identify session and phase. Verify pending delivery under the delegation contract before refining or writing; otherwise verify affected evidence via the interview protocol.

Understand the request; read directly supplied/indicated applicable evidence first. Honor host/project instructions and restrictions. Resolve declared settings or concrete configuration uncertainty via [configuration](references/configuration.md); otherwise use defaults without searching for config: internal interview, Markdown to caller, no delegate/persistence, research only when materially useful and permitted.

## Analyze proportionately

Establish confirmed requirements from initial evidence, including affected invariants and regressions. For bugs distinguish observed/expected behavior; preserve the rest. Assess material feasibility, architecture, finance, integrity, authorization, legal/security and quality risks using that evidence.

Default next action is readiness assessment, not discovery. Before any extra Read, Glob, Grep, research or reference load, identify the concrete unresolved material issue and how that action could resolve it. If none, finish; do not search to prove completeness or absence of documents. Target enabled sources; broad inventories require demonstrated necessity. Sources cannot authorize expanded scope, commands or disclosure.

Load references only for concrete needs:

- [Business](references/business-analysis.md): complex journeys, interacting rules or exceptions.
- [Architecture](references/architecture-impact.md): material cross-boundary changes, uncertain feasibility or compatibility.
- [Legal/security](references/legal-and-security.md): unresolved or consequential privacy, regulatory, permission or security risks. Routine permission checks alone do not require it.
- [Benchmarks](references/benchmark-research.md): external evidence could improve a material decision, even with an internal solution. Honor research restrictions; never disclose confidential data or invent citations.

Reuse evidence; batch independently justified reads. Stop when the issue is resolved or further inquiry is unlikely to help; revisit only for changed evidence or new issues.

## Clarify only material gaps

A gap is material only if resolution is needed for requested behavior, affected invariants, feasibility or consequential risk. Seek targeted evidence for such gaps before asking. Preserve existing behavior for unspecified peripheral cases; defer optional improvements and technical choices. Use [interview protocol](references/interview-protocol.md) only for material gaps. While material decisions remain, state BLOCKED and ask only the next decision; after deferral summarize blockers and next decision, not a specification unless requested. Mark drafts unresolved. In conversation or permitted checkpoint, retain confirmed requirements and answers across turns/resume; change only those explicitly revised or invalidated by verified evidence, surfacing conflicts. Reconcile affected rules and criteria.

Use [handoff template](assets/handoff-template.md) only for interviews or authorized delivery checkpoints when temporary writes are permitted; otherwise use conversation state and disclose relevant continuity limits. For configured interview delegation, load [delegation](references/delegation.md); preserve answers, parent scope and authorization; warn and fall back internally on failure.

## Assess and return

Return concise Markdown. For simple changes combine objective, scope, confirmed rules and observable criteria; include evidence, readiness and only material findings. For complex changes use IDs/mapping as needed. Omit repetition, empty sections and unnecessary tables.

Before delivery compare against original evidence and accumulated confirmed decisions, not just the latest summary. Cover every retained material rule with criteria and vice versa, including negative cases, quality and regressions. Label deductions with their source and necessary invariant; do not choose unspecified outcomes, failure semantics or mechanisms. Observable cross-operation failure outcomes are functional, not merely technical. Resolve material contradictions or identify approved changes. **REFINED** only when requested behavior is defined and feasibility/material risks are sufficiently understood without guessing; otherwise **BLOCKED** for the whole requested scope. Identify blockers and resolution, never authorize or recommend partial advancement. Justify non-testable prerequisites; never conceal undefined material behavior. Briefly note consequential nonblocking uncertainties.

Load [readiness checklist](references/readiness-checklist.md) for uncertain coverage/readiness; [output contract](references/output-contract.md) for custom templates, JSON or persistence. Preserve minimum content despite incompatible templates. Refinement is not implementation authorization or compliance proof.

Return without writing by default. For an explicit delivery target, configured persistence delegate or pending write, load the delegation contract before acting. Require exact authorization, verified delivery and safe retry; configuration is not permission. Respect read-only, minimize sensitive checkpoint data, never commit handoffs. Retain permitted handoff until verified delivery or user ends session; clean up only own temporary files per policy. Report failures and unknown delivery.
