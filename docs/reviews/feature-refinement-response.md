# Response to independent review — feature-refinement

Initial review target: dbdee7db84256be019b1ab79476167008b61a40d.
This response addresses the 20 findings in the supplied review. The decisions below are implementation choices for a review candidate, not evidence of successful runtime behavior or independent approval.

## Disposition and rationale

| Finding | Disposition | Change and rationale |
|---|---|---|
| A01 | Addressed in candidate | Parent owns scope, language, material decision queue, authorization, readiness and delivery; selected interviewer owns mechanics. Preserve standalone guided-discovery unchanged rather than fork or globally change its behavior for one consumer. |
| A02 | Addressed in candidate | Distinguish interactive delegation, applying a loaded protocol in the main session, and internal fallback. No invented host capability. |
| A03 | Addressed in candidate | Handoff identity, schema version, phase, requirement/source revisions and consistency checks. Multiple matching or corrupted states require evidence-based recovery, not arbitrary selection. No database. |
| A04 | Addressed in candidate | Bidirectional coverage of material requirements and acceptance criteria, with lightweight IDs or grouping proportional to complexity. Explicitly justified non-testable prerequisites are distinguished from functional requirements; readiness remains blocked when material behavior is undefined. |
| A05 | Addressed in candidate | Exact authorized target and content verification, version/correlation evidence where available, separate receipt, no uncertain automatic retry. Do not simulate provider idempotency or conditional writes. |
| A06 | Addressed in candidate | Explicit trusted selection boundary and no authority from source text or delegated results. These are behavioral instructions, not an OS-level security guarantee. |
| A07 | Addressed in candidate, validation pending | Fixed synthetic base fixture, 36 variations, scripted answers, expected observations and evaluation procedure. Some host failure cases require mocks; test reproducibility and feasibility still need independent scrutiny and actual runs. |
| M01 | Adopted | Stop investigation when further evidence has low potential to change a material decision. Avoid arbitrary search quotas. |
| M02 | Adopted | Order questions by dependencies and impact. |
| M03 | Adopted | Neutral fact-finding; recommendations for genuine decisions only. |
| M04 | Adopted with limit | Keep current finite rounds; permit a new bounded continuation only on explicit user request. Measure before adding configuration. |
| M05 | Adopted | Map benchmarks to decisions, context differences, applicability and trade-offs; stop when further searches add little. |
| M06 | Adopted | Material observable quality constraints, without inventing numeric targets or designing architecture. |
| M07 | Adopted | Named nested keys, null/list semantics, path bases, cycle detection, type checks and safe no-write behavior for invalid security-sensitive configuration. No config loader. |
| M08 | Adopted | Reuse completed evidence and reconcile affected decisions/checkpoints rather than rerun the entire investigation. |
| M09 | Adopted | Separate refinement metadata from operational delivery receipt; no redundant write to report prior write. |
| M10 | Adopted | Material regression protection and corresponding observable acceptance criteria, proportional to change. |
| B01 | Adopted | Explicit software requirements and acceptance-criteria activation, distinct from generic discovery. |
| B02 | Deferred | Git commit SHA is enough for this unreleased candidate; release metadata can be added when publishing versions. Avoid two independent version authorities now. |
| B03 | Adopted | Root README uses portable folder guidance and links to host documentation rather than prescribing one OS path. |

## Intentional limits

Preserve the approved standalone, hybrid configuration and optional composition architecture. No new runtime, plugin framework, configuration engine, database, mandatory tracker, or mandatory external research. Do not create separate skills for the three domain lenses at this stage. The fallback is deliberately nonblocking for unavailable delegates, but cannot manufacture missing material requirements or permission to write.

The guided-discovery skill is unchanged. Its different queue, language, handoff and completion rules are scoped by the parent's composition contract when used as an interviewer. Whether hosts honor that contract is an open empirical question; if incompatible, the parent falls back and reports the failure. Do not treat this choice as proven merely because it is documented.

## Validation status

No live Codex, Cursor or Claude evaluation, official Agent Skills validator execution, token measurement or independent acceptance has been performed in this revision. Test scenarios are proposed evaluation instructions, not results. The PR remains a draft; no merge is authorized by this response.

## Request for independent re-review

Review the actual latest PR diff and all relevant skill files, including unchanged guided-discovery. Evaluate each disposition against the original report; mark resolved, partially resolved, unresolved or new regression, citing exact file/section evidence. Do not assume a proposed fix works merely because this response says it addresses a finding. Challenge the scope boundaries, fallback, trust, handoff consistency, coverage, persistence and test fixture quality. If you disagree with any decision, explain why, its practical consequence, severity, and the smallest preferable alternative. Distinguish proven document defects from runtime hypotheses. Identify blockers for exploratory tests versus formal acceptance and merge. Do not modify files or merge. 

## Follow-up to second independent review

Second review target: f128770d167fa126cc76e8dcc7069652422fe041. Reviewer reported 14 resolved, five partially resolved and one accepted deferral; no demonstrated critical defect. Adopted narrow corrections rather than another architectural cycle:

- A01/M03/N06: explicit precedence of parent interview constraints, neutral factual questions, permitted handoff and continuation. The existing language setting governs the entire interaction and artifact, avoiding a second setting. guided-discovery remains unchanged.
- A05/N01/N02: record operation identity, intended revision, correlation and prior version before writes; verify a pending operation on resume. Direct fallback is eligible for never-attempted or verified nonexecution only. No custom idempotency engine.
- M07/N04: retain valid lower-priority ordinary settings after malformed overrides; do not re-enable explicitly disabled research. Define source null/list behavior. Limit hybrid configuration to one central reference, rejecting chains because no current requirement justifies them.
- N03: honor read-only and local temporary policy, minimize sensitive handoff content and use conversational state if writes are prohibited.
- N05: supplement incompatible templates or use default, explaining the incompatibility; preserve minimum contract.
- A07: correct ambiguous prompts, authorization and failure fixtures, explicit limit, competing requirement sources, undo semantics, concurrency mock, central-reference and activation cases. Add focused read-only, pending delivery, language, null/invalid research and direct fallback scenarios. Avoid full Cartesian execution; start with nine representative cases and select further cases by supported modality and risk.
- B02: retain accepted deferral until release. No new architecture, runtime, mandatory delegates or extra version authority.

These are static changes only. No agent runs, official validator execution, mock results, token measurements or mergeability verification are claimed. Independent reviewer should focus on concrete remaining blockers and pilot design rather than repeat a broad architecture review. Real writes remain excluded until persistence behavior is validated.

## Third review closure

Review target: 67875bbdb3dd640798f44fb8018b1746c01f36a2. Independent reviewer approved controlled exploratory validation; composition, persistence and merge remain unvalidated. Adopted R01: read-only T37 stays in one session. R02: create and verify a delivery-only checkpoint before a write when permitted and available, including tasks without interview; disclose session-only fallback if storage fails. R03: clarify T06/T21/T23/T27/T40 fixtures and observations, fix the test table boundary, align baseline interview instructions, and explicitly verify the T38 checkpoint. These are narrow corrections, not architectural expansion. Start with standalone T01/T02/T03/T05/T06 on the usual host. Use synthetic data, no real writes, and compare against a no-skill baseline. No live tests have been performed by this change. Further revisions should be driven by actual test evidence.

## T01 exploratory efficiency experiment

Host: Claude Code 2.1.341, claude-opus-5-5. The user supplied CLI results from the disposable Harness-Lab. No production data or writes were involved.

| Run | Aggregate input including cache | Output | Thinking (included in output) | Turns | Reported list cost USD |
|---|---:|---:|---:|---:|---:|
| Baseline, restricted | 32517 | 2654 | 545 | 4 | 0.1067496 |
| Manual skill reading, restricted | 75636 | 6635 | 3507 | 13 | 0.2419802 |
| Slash invocation, restricted (activation unconfirmed) | 33066 | 2564 | 723 | 4 | 0.0977196 |
| Slash invocation, unrestricted, project settings, read-only tool list | 60202 | 4953 | 2130 | 11 | 0.2331692 |

Baseline unnecessarily questioned the allowed status and raised an unsupported blocker. The manual and unrestricted skill runs returned REFINED without questions, with some residual assumptions/derived rules to assess. The unrestricted transcript showed ten distinct tool-use IDs: three project document reads, six reference reads, and one broad Glob. Duplicate log records were not duplicate tool calls. Native activation in that run is consistent with the transcript but not conclusively established. Different host flags and cache states confound baseline comparisons. Reported list cost is not necessarily a subscription charge. These totals are cumulative across requests, not single-context sizes.

Candidate change at c123763c56ddd25a2e120962b920b5783093a89e: keep the default path self-contained and concise; only load references for concrete triggers; retain all nine detailed references and their operational contracts. Do not scan a repository solely to prove completeness, batch independent reads where supported, and avoid repeating requirements across output sections. The main document decreased from 6,116 to 5,601 characters (approximately 8%); the hypothesis is reduced reference loading and output duplication, not that total package size predicts cost. Character counts are not token measurements. This follows the progressive-disclosure principle described at https://agentskills.io/specification and https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices.

Next: rerun T01 with the exact previous unrestricted slash invocation, same model and fixture, changing only the installed skill revision. Compare distinct tool calls, cumulative tokens, thinking, list cost, time and semantic coverage. Do not accept a cheaper run that invents material rules, omits required behavior or incorrectly reports readiness. One run is exploratory, not a stable estimate; repeat if needed and exercise complex/interview/configuration/persistence cases before accepting the optimization. No live optimized run has been completed yet.

## Fourth review follow-up

Reviewed target da9bbd9649f5aa5ac2c0f523c16d77d38b949d9e. E01–E04 accepted: restore explicit no-modification boundary, reconcile affected rules after clarification, route explicit delivery targets/delegates to persistence contract, and verify pending operations before further refinement. Condense existing wording rather than add another mandatory reference or workflow. Core file reduced from 5,610 to 5,274 JS string code units (~6%); these are not token measurements. E05/E06 remain empirical risks: use T06/T07 and T10/T40 rather than load all references proactively. E07/E08 accepted: independent proportional-loading checks and controlled old/new comparisons, recording activation and separate cache metrics. E09 accepted: clarify T21/T23/T38, fix editorial error and add T43 for direct authorized delivery without delegate. T01 oracle explicitly covers all material rules, including rejected side effects, repeat rejection, consistency and preservation of other operations. Test guidance is not runtime context. No guided-discovery changes, new infrastructure, or merge.

For the controlled A/B use pre-reduction commit 67875bbdb3dd640798f44fb8018b1746c01f36a2 and candidate skill commit 66c4a860519b079cbb211219ef0fabb3a2a25e9b, with the same lab path and exact F1 files. Install the entire skill directory from each revision in turn, removing stale files only from that disposable installed skill folder. Use fresh sessions, same explicit effort and model, project settings, read-tool allowlist, no MCP, no external research or edits. Capture stream-json with verbose init/events for both; record effective tools and skill registration, distinguish registration from proven invocation. Verify fixture hashes and installed revision outside the agent. Prior historical results are context, not a controlled A/B substitute. Run one pair first; repeat if necessary. No live A/B has yet run; actual savings, activation, and safety of unrestricted mode remain unproven. Restrict this test to the disposable synthetic lab, not production data or writing.

## Standalone pilot: proportionality regression and corrective candidate

Base revision inspected: 305b9f1c0fe748954051afabc1adc5d52f41bd6d. User-reported first standalone round, Claude Code 2.1.341 / Claude Opus 5.5: T01 pass with reservations, T02 pass, T03 pass with reservations, T05 fail, T06 pass. The user also reports a positive prior efficiency experiment. Raw transcripts, exact pilot revision/flags and per-case token measurements were not supplied for this round; these statuses are reported observations, not independently reproduced results.

### Critical assessment

- **T05 (high impact on routine usability):** the fixture specifies a crash on empty search, all items as expected result, and preservation of nonempty search. Unrelated expense documents do not resolve that task. Whitespace normalization could be material if an applicable existing rule or the requested change actually depends on it; no such evidence is reported here. Do not define whitespace semantics, assume how the product currently treats them, or require an answer merely because a peripheral case exists. Preserve existing semantics. REFINED is appropriate for this fixture, not a universal exemption for bugs. A short requirement involving money, authorization, data integrity or failure semantics may still require investigation and BLOCKED.
- **T01 (medium):** necessary consequences of the explicit unique-audit/consistency invariant are legitimate deductions. Concurrency is not intrinsically out of scope, but an unconditional concurrent-success guarantee, invented audit fields, or assumed behavior of other operations is not supported just by the fixture. Label necessary deductions and identify their source; leave implementation mechanisms to planning. Preserve existing behavior without specifying unknown behavior.
- **T03 (medium):** BLOCKED after an unresolved material conflict is correct. A concise question naming conflicting sources is sufficient before the decision; a long provisional specification risks repeated output and false impressions of approval. If a draft is explicitly requested, label unresolved decisions.
- **T02/T06:** preserve material authorization and independent failure questions; do not weaken feasibility, risk, evidence, negative-case or coverage gates.

### Causes and changes

The prior core already required proportionality and materiality, but its phrase "gaps affecting scope, observable behavior, feasibility or material risk" lacked a necessity test relative to the requested change. "Affected behavior" discovery could invite peripheral searches. The domain lens lists may encourage enumeration; "full relevant scope" in the interview protocol and the default output contract could encourage premature synthesis. These are plausible textual contributors, not proven causal mechanisms without controlled runs and logs.

Changes replace existing passages rather than create new modes or workflows:
- SKILL.md: use applicable evidence, stop when sufficient, skip unrelated features; define a material gap by necessity for requested behavior, affected invariants, feasibility or consequential risk. Preserve unspecified peripheral behavior; defer optional improvements/technical choices. Ask only the next decision; no unsolicited provisional artifact. Ground criteria in evidence or necessary entailment, label deductions and cite their basis. Retain evidence-based readiness, all write/authorization/recovery safeguards and conditional reference loading. Condense wording elsewhere.
- business-analysis.md: scope the existing checklist and ground criteria; keep proposed rules separate.
- interview-protocol.md: align the queue with the parent's necessity test, avoid premature artifact, reconcile affected requirements.
- readiness-checklist.md: align materiality and bidirectional evidence coverage, without weakening the feasibility or risk gate.
- scenarios.md: strengthen evaluator observations for T01/T02/T03/T05/T06; preserve T05 fixture verbatim; add T44 as contrast with a material financial-integrity gap. Clarify reproducibility, prior context and measurement.

No changes to guided-discovery, delegation, configuration, benchmark, architecture, legal/security, output contract or handoff template; no new reference, runtime, config or mode. The existing design already follows progressive disclosure (https://agentskills.io/specification and https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices, consulted in prior efficiency review). This correction targets observed behavior rather than another structural redesign.

### Size (UTF-8 bytes of fetched text)

| File | Before | After |
|---|---:|---:|
| SKILL.md | 5274 | 5260 |
| references/business-analysis.md | 1506 | 1597 |
| references/interview-protocol.md | 2611 | 2699 |
| references/readiness-checklist.md | 1928 | 2061 |
| tests/scenarios.md | 14948 | 17954 |
| docs/reviews/feature-refinement-response.md | 13837 | 21820 |

Core is 14 bytes smaller; the four runtime instruction files together grow by 298 bytes (11,319 to 11,617), in conditional references, not mandatory context. Tests and review history are evaluator material, not runtime instructions. Byte counts do not measure tokens, context accumulation or subscription quota. The user reports significant differences in initial Claude context when skills are disabled; cache also affects measured cost. Do not attribute those differences exclusively to this skill.

### Targeted revalidation

Run T05 first on the same fixture, lab state, model and host as the failed run. Retain unrelated expense files if originally present; do not direct the agent to read them. Check actual file reads and final behavior: no crash, all items, nonempty search unchanged, no new normalization rule, no questions, no unrelated reads, REFINED. Verify the exact fixture is unchanged. If original invocation or directory state cannot be recovered, record the limitation and use identical neutral prompts and lab state across a fresh old/new pair. Then run T44 (material bug gap, ask, BLOCKED after deferral), T01 (all requirements, grounded deductions, no questions), T03 (concise conflict question, BLOCKED after deferral), T02 (one permission question, REFINED after answer), T06 (failure question, BLOCKED after deferral). Use scenario oracles outside the agent context; no unsolicited answers. Compare against this base with skills enabled in both revisions, same host/model/effort, fixture, tools, invocation and settings, new sessions; record initial context where available, fresh/cache input, output including thinking, thinking subset, turn count, distinct tool calls, read paths, questions, readiness, elapsed time and list cost. Historical data are reusable only if comparable. Repeat ambiguous runs, not a full factorial experiment. Quality first; no unjustified increase on comparable correct runs.

### Regression risks and limitations

A narrower discovery rule could omit relevant hidden constraints, particularly authorization, integrity, compatibility or architecture; material risks remain explicit triggers and T02/T06/T44 exercise them. T07/T10/T40 remain useful directed checks if risk/configuration routing regresses. Grounding criteria may be interpreted too strictly and omit valid logical consequences; T01 must test completeness as well as invention. Compact interviews must preserve decision context, neutral factual questions, numbering, state and material options; T03/T02/T06 verify this. No change to composition behavior is claimed as validated. The T44 contrast is a new evaluator case, not a rule specific to search or transfers.

Only static edits and source/fixture checks were performed. No Claude/Codex/Cursor runs, official validator, token measurements, independent acceptance, composition or persistence validation performed for this corrective candidate. No merge. Advance to composition only after independent review and successful directed regression.

## T05 revalidation: discovery ordering and compact output

Base inspected: 54e591e254d9ad788cad5ba399ae0ae4404d7ed5. User-reported results on Claude Code 2.1.341 / Claude Opus 5.5, original T05 fixture unchanged:

| Metric | Before previous correction | Revalidation 1 | Revalidation 2 |
|---|---:|---:|---:|
| Input tokens | 46582 | 36211 | 36350 |
| Output tokens | 1563 | 2240 | 2336 |
| Questions | 1 | 0 | 0 |
| Readiness | BLOCKED | REFINED | REFINED |
| Reported estimated USD | 0.0950 | 0.1077 | 0.0596 |

The previous correction improved readiness and eliminated questions in both reported runs. Neither is a full T05 pass: first-run tool evidence supplied by the user identifies Read of docs/bug.md, docs/existing-tests.md, docs/product.md, docs/architecture.md, and Glob **/*. Only bug.md was relevant. The second output demonstrates knowledge of unrelated expense rules and a paid-cancellation contradiction, but its actual read paths are not yet verified. The user confirmed corrected instructions in the first run's api-request-blob; activation failure is not an adequate explanation for that run. Both outputs were unnecessarily elaborate. Input totals fell approximately 22%, while output rose about 43–49%; cache differences prevent attribution of financial variations or proof of skill-specific token savings. Raw transcripts and cache breakdowns were not independently inspected here.

### Diagnosis and minimal correction

The user hypothesis is plausible, not established causality. The prior core says to stop when supplied evidence suffices, yet lists a broad assessment and places configuration inspection before sufficiency. "Investigate before asking" can be read as unconditional preparation. Configuration defaults say to discover relevant sources without an explicit necessity condition. Together these permit an agent to gather generic project documents before judging relevance. The existing compact-output instruction groups rules and criteria but still enumerates a full set of sections, encouraging checklist-shaped output. Severity: high for routine usability and repeated cost, not a demonstrated safety breach.

Other explanations remain possible: host/project instructions or the original prompt might name additional documents, the agent may follow filename conventions or carry context from a prior session, or simply disregard already clear instructions. Exact prompt, effective configuration, host-injected context and tool event order are needed to distinguish these possibilities. If the caller explicitly requires unrelated files, the task contract itself may conflict with the no-unrelated-read oracle; do not change the prompt to manufacture a pass. Inspect and report any such conflict. A broad Glob may be justified for a concrete cross-cutting issue; it is not justified merely to confirm that no other documentation exists. Restricting tools would conceal the behavior and is not a fix.

Changes:
- SKILL.md: first understand request/read directly supplied or indicated applicable evidence, honoring host/project instructions and declared configuration. Assess initial evidence and risk before extending investigation; lists are relevance checks, not mandatory searches. Require a concrete in-scope gap/risk and needed evidence before further reads, use targeted queries and enabled categories, reassess sufficiency and stop. Missing extra documentation alone is not a gap. Replace unconditional investigation-before-question wording with targeted evidence for material gaps. Compact output combines objective/scope/rules/criteria and retains evidence/readiness and material findings; omit repeated content, empty sections and unnecessary tables.
- configuration.md: align automatic discovery with concrete material need, use defaults without searching for undeclared settings, preserve explicit configuration, precedence and disabled-source behavior. This avoids a contradictory instruction when the reference is legitimately loaded.
- output-contract.md: explicitly allow combined applicable content and omit redundant/immaterial sections, including when the detailed reference is loaded. Metadata, templates and receipt contracts unchanged.

No changes to tests/scenarios.md, fixture, prompt, or test oracle; no new reference, mode, stage, or runtime. Existing no-write, resumption, evidence, interview, delegation, risk and readiness protections retained. Other references and guided-discovery unchanged. This is an ordering clarification of the existing workflow, not a separate simple-bug mode. Previous references to official progressive-disclosure guidance remain applicable; no additional external research was necessary for these observed local failures.

### Sizes (UTF-8 bytes)

| File | Before | After |
|---|---:|---:|
| SKILL.md | 5260 | 5702 |
| references/configuration.md | 4123 | 4189 |
| references/output-contract.md | 2032 | 2183 |
| docs/reviews/feature-refinement-response.md | 21820 | 29504 |

Core increases by 442 bytes (8.4%), despite replacement/condensation; the two conditional references add 217 bytes combined. This is a deliberate trade-off for explicit ordering and consistent contracts, not a claim of token savings. No arbitrary length, tool-count or token target; measure actual behavior.

### Regression risks and next validation

Risk of premature sufficiency: a terse request can conceal consequential constraints, especially finance, integrity, permissions, architecture or legal/security. Preserve the relevant risk screen and gate; T44 is the immediate contrast after T05, T02/T06 retain real permission and independent-failure questions. Configuration discovery must not ignore settings declared by applicable project instructions or explicit caller configuration; T10/T40 remain directed checks if needed. Compact output must still cover all material requirements and criteria; T01 tests coverage and grounded deductions, T03 tests concise conflict handling. A missing relevant source may be a material gap; missing unrelated documentation is not. No general presumption of feasibility or compliance.

First obtain independent review of this diff; then repeat T05 with the original prompt, unchanged fixture, same lab and unrelated files, host/model/effort, permissions, effective configuration and tools; do not restrict tools, remove distractors or provide the oracle to the agent. Use fresh sessions and inspect activation/injected instructions, distinct tool IDs, read paths, Glob arguments, output and readiness. Recover original prompt from the previous transcript; if unavailable, report the reproducibility blocker rather than substitute a different prompt and call it the original test. Pass requires REFINED, no unnecessary question, no new rule, unchanged nonempty behavior, correct empty-search outcome, no irrelevant reads or unjustified broad Glob, proportional output. Readiness alone is insufficient. Inspect second prior transcript if available. Record initial context, fresh/cache input, output/thinking, turns, time and list cost; compare quality first with same skills-enabled conditions; no arbitrary quotas. Repeat if variable. After a full T05 pass proceed T44, T01, T03, T02, T06 in that order, preserving their existing criteria. Do not advance to composition on partial T05 success.

Static changes only; no local Claude execution, independent review result, verified behavioral fix or new token measurement. Independent reviewer should challenge whether the revised order preserves applicable configuration and risk discovery without unnecessary reads, and whether output stays complete. PR remains draft; no merge or real writes authorized for the pilot.
