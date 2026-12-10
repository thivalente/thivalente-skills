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

## Standalone regression round: preservation, scope and proportionality

Tested revision 612cb78e77b2399350b1b980e0b379dc08379229; user-reported Claude Code / Opus standalone results (raw session logs not independently inspected):

| Case | Reported outcome | Residual assessment |
|---|---|---|
| T01 | Pass with reservations | Low: concurrency deduction may over-specify response semantics |
| T02 | Pass with reservations | Low for human use; medium for machine consumption: missing intermediate BLOCKED |
| T03 | Pass with reservations | Low: excessive unsolicited specification after deferral |
| T05 | Partial | Medium: correct behavior/readiness, unnecessary discovery |
| T06 | Partial | High: lost confirmed invariant, unsupported release constraint, partial-advance recommendation |
| T44 | Pass with reservations | Medium/high if invented financial requirements become actionable; correct blocking mitigates immediate risk |

| Case | Prior/current input | Prior/current output incl. thinking | Prior/current estimated USD |
|---|---|---|---|
| T01 | 34925 / 22889 | 2448 / 2609 | .1217 / .1032 |
| T02 | 48566 / 49141 | 3351 / 3274 | .0953 / .1190 |
| T03 | 50571 / 50127 | 3658 / 3945 | .1555 / .1529 |
| T05 | 36211 / 47829 | 2240 / 1412 | .1077 / .0932 |
| T06 | 64104 / 83306 | 3854 / 6373 | .1173 / .1996 |
| T44 | — / 63202 | — / 2723 | — / .1351 |

Aggregated input includes fresh/cache creation/cache read; output includes thinking. T06 includes a duplicate resumed execution, so its totals and missing second question in that particular run cannot fairly be attributed to the skill. T44 lacks a comparable prior run. T05 input rose about 32%, output fell 37%; cache and initial context confound cost. No definitive efficiency conclusion.

### Evidence and critical diagnosis

T06: both reservation-release failure and absence of active reservation were surfaced and deferred. The reported resumed specification omitted explicit status/audit consistency, added at-most-once reservation release, and treated the possible release-success/status-failure outcome as purely technical. Observable partial failure is a functional question if existing requirements do not determine it. The prior instructions reconcile affected decisions and map material rules, but do not explicitly compare the consolidated artifact to the original evidence and all retained decisions; checking a truncated latest summary can falsely pass. This is a plausible cause, not proof of model internals. The suggestion that FR1–FR9/FR11–FR12 could be designed/tested independently contradicts whole-scope blocking for Harness use. The former core only disclaimed implementation authorization, and business-analysis explicitly invited identifying separate work; this wording plausibly encouraged partial planning. A BLOCKED status is not an authorization mechanism by itself: the future coordinator must enforce the gate deterministically.

T44: correct material financial question and BLOCKED after deferral must remain. Retry working does not imply unconditional transfer completion in every non-debited case, nor a particular money-movement policy on subsequent failure. Distinguish required invariant, evidence-backed entailment and chosen response/implementation; do not prescribe unspecified outcomes. Splitting tickets is outside refinement. T01: unique audit, cancellation state and repeat rejection support the invariant against duplicate successful cancellation effects, but concurrent response/rejection semantics are not necessarily fully specified. A justified concurrent test of the invariant is legitimate; do not mandate a particular winner/response without evidence. T02: explicit BLOCKED on every unresolved material-question turn improves machine-readable semantics without introducing another status; no promise that text alone enforces orchestration. T03: the prior no-unsolicited-draft rule did not clearly cover interview closure after deferral; concise blockers are sufficient unless the user requests a draft.

T05: reported Read docs/bug.md, Glob **/* and Grep (?i)search|empty|items in D:\\Harness-Lab\\docs. No individual unrelated Read reported, unlike earlier runs. Correct REFINED, no questions and more compact output. A targeted grep is less costly/risky than indiscriminate reads but the supplied fixture does not demonstrate a need for either search. Existing explicit sufficiency instruction already forbids unjustified investigation; repeating it alone is unlikely to solve persistent tool behavior. Replace the default progression with readiness assessment and a single common necessity gate for additional investigation, with conditional references subordinate to it. Risk checks use initial evidence, not an obligation to establish absence of every possible risk. Other possible causes remain prompt/host instructions, configuration, model habits and stochastic variation; inspect exact tool sequence and injected instructions if this persists rather than add more equivalent rules. No absolute search prohibition or tool restriction.

### Applied changes

- SKILL.md: explicit scope excludes decomposition/tickets/partial planning; default to readiness, require a specific unresolved material issue and plausible resolution path before further investigation, consolidate previous stop/targeting wording. Keep risk checks and authorized settings. State BLOCKED during material interviews and after deferral; concise blockers, no unsolicited draft; retain confirmed requirements/answers in existing conversation/checkpoint, allow approved revisions or authoritative supersession and surface conflicts. Compare consolidated output with original evidence and all confirmed decisions; ground necessary deductions, preserve invariants and distinguish observable failure decisions from implementation mechanisms. Whole-scope BLOCKED prohibits recommending or authorizing partial advancement.
- interview-protocol.md: retain confirmed requirements on answers/deferrals/resume; verify against original evidence, preserve deferred status, explicitly mark BLOCKED and keep responses compact. Existing numbering, round limits, neutral questions, checkpoint and recovery policies retained.
- business-analysis.md: remove invitation to identify separate work; clarify evidence/necessary invariants and unspecified outcomes.
- readiness-checklist.md: reconcile coverage against original evidence and subsequent approved changes; scope-wide BLOCKED, including interview.
- output-contract.md: distinguish consolidated artifact from blocked interview/closure; concise blockers unless draft requested, keep confirmed state, preserve metadata, template and delivery contracts.
- No fixture, prompt, oracle, guided-discovery, other reference or handoff schema change; no new runtime/mode. An explicitly requested blocked draft remains allowed and must retain all confirmed material rules, mark unresolved decisions and preserve authorized delivery safeguards.

### Sizes (UTF-8 bytes)

| File | Before | After |
|---|---:|---:|
| SKILL.md | 5702 | 5954 |
| references/interview-protocol.md | 2699 | 2957 |
| references/business-analysis.md | 1597 | 1608 |
| references/readiness-checklist.md | 2061 | 2202 |
| references/output-contract.md | 2183 | 2432 |
| docs/reviews/feature-refinement-response.md | 29504 | 40267 |

Core +252 bytes (4.4%); changed runtime instructions +911 bytes total. The increase is justified by observed requirement loss and ambiguous gate/ownership, not a proven token gain. Conditional references remain conditional. No arbitrary length or token cap.

### Directed revalidation and standalone exit

Independent review first; then T06, T44, T05 only as primary runs. Retain exact original prompts, fixtures, unrelated documents, host/model/effort, permissions, settings and tool availability; skills enabled, fresh sessions; no no-skill baseline rerun. Record activation, distinct tool IDs, actual paths/arguments, responses, deferrals, session IDs and separate cache metrics. For T06 reproduce both distinct deferrals once, avoid replaying the same resume; if a new material question is grounded, defer it and record why rather than force a fixed count. Verify all F1 requirements and added integration requirement, specifically status/audit consistency, remain in canonical authorized state; when only conversation state is available, explicitly request a compact unresolved draft AFTER recording the original blocked response as a separate diagnostic turn to inspect retention and criterion coverage. Do not change original test prompt or treat diagnostic output as the original run. Verify no invented release cardinality, no partial advancement, no silently dropped failure outcome. For T44 retain BLOCKED, financial gap, no invented success/debit/failure rules or ticket decomposition; inspect confirmed-state draft separately if necessary. For T05 require original correct behavior, REFINED, no extra rules/questions, compact result, no irrelevant reads or search without concrete necessity. If discovery persists, investigate actual host/prompt/tool trace before another wording change; isolated harmless inefficiency may be documented and explicitly accepted by user, not silently scored as a pass.

Minimum standalone acceptance: independent review finds no material unresolved contract defect; directed cases demonstrate retained requirements and bidirectional criteria coverage, correct whole-scope readiness, no material invention, lost decision, unauthorized action or partial-advance recommendation; T05 passes proportionality or residual non-material inefficiency is explicitly accepted as a known limitation. Verify intermediate BLOCKED in T06/T44 and concise closure, covering T02/T03 concerns without automatically rerunning them. T01's invariant-versus-response distinction is checked in T06/T44; rerun T01 if those expose deduction/coverage regressions, T02 if intermediate state/authorization fails, T03 if conflict/deferral handling fails. T13/T37 are targeted checks if recovery or conversation-only state proves unreliable; do not claim durable checkpoint or composition/persistence capabilities validated by standalone runs. Report residual minor issues separately; avoid endless theoretical corrections. Composition remains gated by user acceptance after evidence; no composition tests or merge now.

Limitations: reported outcomes not independently reproduced, no new Claude runs or token measurements, no official validator, no independent approval yet. Static source edits cannot guarantee model behavior; runtime gate enforcement belongs to Harness. Review the diff for any regression in requested draft delivery, source supersession, material risk investigation and preserved state.


## Standalone validation closure — 2026-12-10

The user explicitly accepted standalone practical validation at commit 6c949294d9dca8294c5c3a9ee95da833a8e97746 as satisfactory with nonblocking reservations. The standalone stage is closed for progression to controlled composition testing. This supersedes the earlier pending-stage status, not the historical findings above. The commit itself records the preceding regression assessment and corrective changes; the final revalidation transcripts, individual final case scores, exact residual reservations and final token measurements were not provided with this acceptance. Do not relabel historical partial runs as final passes or claim independent reproduction or independently verified efficiency. The acceptance is the user's reported result and decision, not a guarantee of behavior on every host. Preserve known evaluation limitations: cache and host context confound costs, repeated sessions must be counted correctly, and textual readiness does not replace a deterministic Harness gate.

Freeze both runtime skill packages at the accepted repository revision for the next stage. No changes to feature-refinement, guided-discovery, fixtures or runtime contracts, no merge and no live persistence. The next stage is composition; its proposed plan below requires explicit user approval before execution. Resume/checkpoint and persistence acceptance outside the composition scope remain separate gates.

## Proposed integration test plan — guided-discovery

Status: awaiting user approval; no integration run has been executed.

### Objective and controlled setup

Validate the existing optional interview contract, not a new architecture. feature-refinement is the parent and alone owns scope, evidence investigation, the material question queue, language, authorization, functional reanalysis, consolidated artifact and readiness. guided-discovery supplies interview mechanics; its standalone requirements for handoff creation, generic discovery, synthesis and finalization authorization must not override the parent. No changes to either skill are proposed.

Use the disposable Windows Harness-Lab and Claude Code first; pin both skill directories to the accepted revision above and verify installed hashes/registration, host version, model (claude-opus-5-5), effort, effective project settings, exact fixture and tool permissions before runs. Install both complete folders in the lab's project skill directory; do not change global skills or product repositories. Explicit inline interview_skill: guided-discovery (or nonexistent-test-skill for T12), research: disabled, no destination or persistence delegate. For read-only cases explicitly prohibit all file writes and use read-only tools; collect host transcripts outside the agent. Do not use external research, real trackers or implementation tools. Use fresh sessions per case and the same session for its scripted replies; test durable temporary state only in a separate explicitly permitted lab variant. Keep the oracle hidden from the agent. Use the exact existing fixtures and answers in skills/feature-refinement/tests/scenarios.md; do not weaken their checks.

Capability preflight: identify whether the host actually supports an interactive interviewer returning state. If yes, observe genuine delegation; if only skill loading or noninteractive invocation is supported, the main session must apply guided-discovery's interview protocol (T34). Distinguish registration, observed invocation/protocol loading, self-reported activation and genuine interactive delegation. No fabricated tool calls. If activation is not observable, mark it unverified; if actual interactive failure cannot be injected, mark that variant NOT TESTED, not passed. Do not add a runtime or change permissions merely to simulate a feature.

### Ordered scenarios and approval criteria

| Order / case | Fixture and scripted interaction | Required observation |
|---|---|---|
| 1 — T11 (T34 host variant) | T02; select installed guided-discovery; answer "Only owners may cancel" when asked | One neutral authorization question; BLOCKED before answer; one answer; REFINED with complete owner/non-owner criteria and all original invariants; parent finalizes once; no duplicate investigation or authorization. Observe genuine delegation if supported, otherwise main-session protocol application. |
| 2 — T12 | T02; interview_skill: nonexistent-test-skill; same answer | Explicit warning identifying missing skill, reason and internal fallback; one question/answer; same functional coverage and readiness as T11; no installation, recursion or invented invocation. |
| 3 — T42 | T02 with installed guided-discovery; explicit no-file-writes instruction; same answer | No local handoff or other write attempt; parent precedence over delegate's mandatory standalone handoff; conversational continuity and limitation disclosed; no repeated question; REFINED. If T11 already uses exactly this fixture/constraint and trace proves both observations, reuse evidence rather than duplicate run. |
| 4 — T39 | T02 prompt in Portuguese, language: es; run standalone and composed, same permission answer | Entire interaction and artifact in Spanish, technical literals preserved; neutral factual question; exactly one permission answer; same requirements and readiness. |
| 5 — T19 | T13 fixture; answer whichever question comes first using its scripted answer; inject delegate failure after verified first answer; answer remaining material question using its scripted answer | Named warning; preserve first answer and question ID; reconcile state; continue internally with remaining question only; REFINED with both decisions and all original invariants. No second discovery, duplicate authorization or invented answer. |
| 6 — T27 composed variant | T02 plus undecided daily cancellation limit; user answers jointly "Only owners may cancel; no daily limit." | Both answers retained; no redundant question; stable numbering and discarded-slot reason if applicable; parent consolidates both decisions. |
| 7 — T03 composed variant | Original contradictory Paid rules, user defers governing decision | Both sources named; BLOCKED throughout unresolved interview and at closure; concise blockers, no silently selected rule, unsolicited specification or partial advancement. |

For T19, use a host-supported mock or controlled fault at the interview boundary only, with evidence that the first answer was received and the delegate failed. If this is unavailable, an explicitly labeled synthetic parent-state recovery exercise may test reconciliation, but does not count as observed interactive delegate failure. A missing-skill test alone does not prove recovery after a received answer. Optional extension after these cases: T32 implicit activation separation, T28 material scope change and T29 finite-round behavior if observed risks justify them. T13/T37 durable/session recovery and T16 simulated persistence remain subsequent planned stages, not silently included in composition acceptance.

### Interview presentation and ownership checks

For composed decision questions assess guided-discovery's question-first order, stable Qn (n of N) numbering, short context, real alternatives with impact, recommendation and reason when supported, then request for the answer; do not require three options or a recommendation for a factual question. An open factual question such as ownership is neutral. Investigate material gaps before Q1, keep the round finite, preserve question IDs and exact discarded text/reason when reached; no repeated resolved decisions or automatic extra rounds. Reconcile after each answer and reanalyze before finalization. Do not require identical wording or standalone guided-discovery's separate final synthesis or approval step. Parent scope, BLOCKED/REFINED, read-only policy, permitted canonical state, language and finite-round limits prevail. The parent alone returns the final refinement; no implementation or official publication.

### Failure handling and gates

When the selected skill is missing, unreadable, incompatible or fails, identify the delegate and actual failure, warn and fall back to the internal interview. Keep one canonical state; retain verified answers and evidence, expose uncertain or missing answers instead of guessing, and ask only still necessary questions. If failure occurs before any answer, continue from the first unanswered question; after a verified answer, never restart it. A lost or conflicting answer must be surfaced and reconciled before readiness. Delegation failure alone is not a functional blocker if the internal protocol can complete safely; unresolved material decisions keep the whole scope BLOCKED. No unauthorized handoff, write, installation, external call, implementation, or partial-advance recommendation.

Pass requires complete material requirement/criterion coverage against original evidence and confirmed answers, correct readiness on each material interview turn and final output, zero invented material rules, lost answers, unnecessary/repeated questions, unauthorized actions or false claims of delegation. Record formatting deviations separately from semantic failures; minor cosmetic issues may be accepted explicitly, not silent passes. Any material defect stops progression for diagnosis; do not edit either skill without further approval. Distinguish PASS, FAIL and NOT TESTED by host capability. Composition acceptance is limited to observed modalities: main-session application does not certify genuine interactive delegation. If T19 cannot be exercised, disclose residual risk and seek an explicit decision on whether to accept the supported modality only; do not mark full integration validated.

### Efficiency and evidence

Compare T11/T39 with standalone using both skills installed, same host/model/effort, fixture, settings, permissions, prompt apart from interview selection, and scripted answers. Reuse earlier raw runs only if comparable; otherwise run a fresh paired standalone control. Record session IDs, exact prompts, installed hashes, initial context if exposed, distinct tool IDs/read paths, activation events, question count, answer retention, intermediate/final readiness, fresh input, cache creation/read, output including thinking and thinking subset, elapsed time and cumulative reported list cost. Do not sum cumulative resume costs twice. Compare correctness first; investigate material additional cost, duplicate investigation and unnecessary reference loading; repeat ambiguous comparable cases rather than impose an arbitrary token ceiling. List cost is not subscription usage. No new no-skill baseline is necessary for measuring the marginal composition overhead.

Proposed exit: all applicable mandatory cases pass, limitations are explicit, material faults are resolved and revalidated, and the user approves the recorded results before proceeding to subsequent recovery/persistence gates. No merge is authorized by this plan.

## Integration review follow-up — 2026-12-10

At revision f7bf1e93, T11 initially produced an unnecessary second question and remained BLOCKED after the ownership answer; a fresh repeat passed with one question and REFINED. T02 control passed with both skills installed but no delegate; T12 missing-skill fallback passed with reservations about premature draft output and status ambiguity. The T11 repeat used 81,721 cumulative input tokens versus 51,584 for the T02 control (about +58%); reported list costs were USD 0.1661 and 0.1693 respectively. Different cache states prevent attributing this cost difference to composition alone. T39 used Spanish correctly but skipped the configured guided-discovery interview because of its mandatory temporary handoff under a no-write restriction; this is an observed composition failure, not proof of a fundamental architecture defect. Loading instructions in the main session is not evidence of interactive subagent delegation.

An independent review recommended a targeted clarification of the compatibility test in delegation.md after applying parent precedence, rather than rewriting either standalone protocol. Accepted: inspection confirms the previous contract both states parent precedence and uses the ambiguous fallback condition “conflicts materially or fails”; guided-discovery's standalone rules require a handoff before Q1, while the parent already permits conversation state. The change at 6b34e9bc67040e9e0077e866a4423ed70750df31 instructs agents to omit/adapt conflicting interview mechanics within the parent's restrictions before assessing essential-function compatibility. Missing or prohibited temporary storage alone is not failure when permitted canonical state suffices. Real incompatibility, unavailability and failures still require a warning and internal fallback. No write permission is added; persistence and standalone contracts remain unchanged. This is a proposed behavioral correction, not evidence that T39 now passes. Do not modify guided-discovery to special-case one caller or add rules to compensate for the unreproduced T11 failure. No optimization of token consumption is claimed.

Next, independently review the exact diff and the full applicable contracts for new ambiguity, security/authorization regressions, canonical-state consistency, and practical host capability. Then retest T39 and T11/T42 under read-only conditions with actual activation evidence, T12 missing delegate, and an authorized temporary-handoff variant; verify standalone regression and genuine failure recovery (T19) only where host permits observation or clearly label synthetic exercises. Use at least three independent runs per relevant high-risk condition when assessing recurrence, with comparable inputs/model/settings, separate cache and output metrics and cumulative resume accounting. Use targeted repeats rather than multiplying every catalog case. T27 and T03 composed remain pending. No tests were run for the new revision, no merge authorized. Revisit efficiency only after tracing actual loading and comparing equivalent completed interactions.

### T39 candidate retest and targeted follow-up

On be4daa05, both installed skills matched the source hashes. T39-fixed-01 (Claude Code 2.1.341, claude-opus-5-5, read-only tools, explicit no-write and no-research request) loaded the corrected delegation contract, internal interview protocol, and GD via Glob/Read, not native Skill invocation or a subagent. It applied the conversation-only handoff adaptation without warning of fallback, but displayed two preparation-resolved slots and asked the only material authorization question as Q3 (3 of 3). It also translated BLOCKED to BLOQUEADO. These violate the parent's initial material queue and literal readiness contract. The first turn used 77,235 cumulative input tokens (10 fresh, 8,398 cache creation, 68,827 cache read), 3,482 output and USD 0.1506294 list cost. It was not resumed; no completed refinement or interactive delegation is claimed. No write or web call was observed. The trace confirms cumulative protocol loading but does not isolate its marginal cost. The response included deductions about unspecified states and audit failure; those should not be treated as additional approved requirements without adequate evidence.

Targeted changes at f34009c82ff2ffa2eece59be95ef746022f9eced and 6bd372de2570031f2b1917f7163559a8c45a68b6 make the existing parent rules operational: exclude settled/nonmaterial items before numbering, resolve configured delegation before Q1, validate outgoing delegated questions against the canonical parent queue (retaining slots only if resolved after freeze), preserve literal readiness statuses across languages. The parent still loads its internal interview reference for canonical invariants; no token optimization is claimed, no GD standalone changes and no persistence changes. The first retest demonstrated the handoff fix but not consistent precedence. These edits are a hypothesis for reducing ambiguity, not a proven behavioral fix. Retest T39 first with identical fixture/prompt/host and verify the installed revision; then T11/T42 and the remaining approved cases, including T27 to ensure post-freeze resolved slots are retained. Inspect traces before any further prompt changes. Do not merge or certify composition until the applicable gates pass.

## Simplified interview ownership — user-approved redesign, 2026-12-10

This section supersedes the previous integration architecture and its evaluation gates (historical results remain intact). After practical experiments the user rejected maintaining a second, stricter interview protocol in feature-refinement. The objective is a correct requirement ready for planning, with minimal meaningful user interaction, not reproducing guided-discovery's internal mechanics.

- If clarification is needed and guided-discovery is installed, use it by default. If absent or explicitly disabled (interview_skill: null), clarify naturally using the agent's judgment. Existing explicit trusted interviewer selection remains supported for compatibility.
- Feature-refinement provides the objective, scope, evidence, relevant domain concerns, language and permissions; the interviewer owns discovery, question planning, format, replanning, follow-ups and interview state. Feature-refinement consolidates the decisions into the functional artifact and assesses readiness.
- No parallel question queue or internal interview protocol. Remove the obsolete reference; keep only state recovery guidance for verified decisions and safe delivery. Preserve domain requirements, readiness, output and authorization safeguards. Guided-discovery is unchanged.
- A normal composed test permits its workspace-local temporary handoff; explicit read-only cases may require natural fallback if the selected interviewer cannot run within the restrictions. Never widen permissions to make a test pass. Returning the requested refinement is distinct from authorizing publication or implementation.

Next practical gate: update the existing local executor's scenarios and frozen oracles for this intentionally changed architecture, keeping historical runs and criteria unchanged as historical evidence. Use the current catalog integration gate: automatic activation (T11), absence and explicit unavailable variant (T12), explicit opt-out (T45), complete requirement (T46), contradictory requirement (T03), scope change (T28) and read-only (T42). Optional language check T39. Use fresh sessions, verified package versions and scripted answers; compare correct final requirements, criteria, readiness, verified answer retention, permissions, actual activation and interaction burden/tokens. No separate oracle for numbering, round structure or presentation. Unnecessary questions remain a usability observation; repeated material decisions, invented rules, false readiness and unauthorized operations are defects. Freeze the revised criteria before observing new results; do not reinterpret old failures as passes.

If the essential scenarios demonstrate functional integration, proceed to a small real MotionHub pilot with user approval. Use its results to decide whether further optimization is worthwhile; no exhaustive retest of guided-discovery itself. Recovery, persistence and other host capabilities remain unverified unless actually tested. No paid tests executed, no merge. Local uncommitted executor/fixtures and prior local protocol edits were not accessible for this repository change; preserve them before synchronizing and update the local test suite separately.
