# Global and project boundaries

> Loaded when adopting the Harness in a project or changing its norms (activity `adoption`).

## ACCEPTANCE-CRITERIA §5. Global × project boundary

Global: this document and the `feature-refinement` skill. Project: where handoff and matrix live, the ID citation syntax in tests, validation commands and the gates that consume the matrix. No rule here depends on a specific language, framework or provider.

## VISUAL-APPROVAL §1. Global × project boundary

| Harness global (this document) | Project (versioned configuration in the project repository) |
|---|---|
| When to require visual approval; when to create the branch | Integration branch, prefix and branch-name pattern |
| How to preserve the approved frontend and how to resume it | Command and route to run the mocked frontend |
| How to treat provisional contracts | Mock strategy, contract references and API patterns |
| Gates: preserve the project's; rules to adapt them | Which gates exist, commands and which is deferred and to where |
| Record on the card (marker) and deterministic discovery | Card provider and identifier |
| Reapproval, decomposition, integration and revalidation | Design System in code, UI patterns, i18n, accessibility |
| Authorization of local server, browser and Playwright for the agent in the visual phase | Local rules that limit those tools |

Global norms reference project settings **by concept name** (e.g. "mocked frontend run command"), never by a path or technology of a specific project. No rule in this norm assumes Angular.

## VISUAL-APPROVAL §13. What this norm does not guarantee

It does not, by itself, prove the real cost and time of the mocked frontend in Analysis, the adequacy of gate adaptations, incremental subtask integration with revalidation, visual drift on a branch published for weeks, or local tool authorization; that depends on the real ROADMAP deliveries. An external design tool is not part of the default flow; adopting one in a future project would be a decision specific to that project, with no requirement in the global flow.
