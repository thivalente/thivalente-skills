# Feature refinement

A portable Agent Skill for clarifying software requirements before technical planning. It investigates business rules, architecture impact and applicable legal/security risks, researches meaningful benchmarks, and resolves material uncertainties. It does not implement code or require a repository, tracker or other skill.

## Installation

Copy the entire feature-refinement folder (including references and assets) into your agent's supported skill location. Consult the host's installation instructions. Invoke by name or ask the agent to refine a requirement. No scripts, credentials or external service are required.

## Standalone use

> Use feature-refinement to refine this requirement: [description]. Read the supplied product and architecture documents. Return the refined requirements in Markdown.

The skill discovers relevant context and uses its own interview protocol when needed. No config file is mandatory.

## Configuration and precedence

The agent interprets configuration as instructions, not executable code. Supply settings directly, identify a project-local skill-specific file, or identify a central project configuration and section. The skill-specific file can reference a central configuration. Precedence: explicit task settings > skill-specific settings > referenced central settings > defaults. Higher-priority lists replace lower ones; null disables optional settings. Paths are relative to the declaring file. Only one central reference is supported; nested central references are rejected. The language setting applies to the entire interaction and artifact. See [configuration](references/configuration.md) for all supported settings.

Example central project file (illustrative, not required):

```yaml
refinement:
  sources:
    product: [docs/product.md]
    architecture: [docs/architecture.md]
  language: en
  metadata_json: true
```

Example project-local skill configuration:

```yaml
central_config:
  path: project-settings.yaml
  section: refinement
interview_skill: guided-discovery
metadata_json: true
```

Tell the agent: "Use feature-refinement with refinement-settings.yaml." The file names are examples only.

## Compose with other skills

Set interview_skill to guided-discovery or another compatible skill. Install that skill separately or provide an explicit readable SKILL.md path. Feature refinement owns investigation and readiness; the delegate owns the interview. If the host cannot delegate an interactive interview, the main agent may apply the selected protocol directly. Parent scope, language and authorization prevail; investigated evidence is reused. If unavailable or unsuccessful, it reports the failure and continues with the internal protocol, preserving answers. Read-only requests also prohibit temporary handoff writes; in that case continuity relies on conversation state.

Set persistence_skill and destination to delegate storage of the final artifact, for example to a tracker or local documentation tool. A persistence delegate is optional and is not bundled. Example task settings:

```yaml
persistence_skill: my-record-writer
destination: "explicit target record or file"
metadata_json: true
```

Authorize the exact create/update operation separately or in the initial task. Configuration does not itself authorize external writes. Without a delegate or destination, the default is returning the result. If storage fails, the artifact remains available to the caller; an uncertain write is verified before retrying, using the original operation identity and intended content.

## Output

Markdown requirements and observable acceptance criteria, with REFINED or BLOCKED. Optional compact JSON refinement metadata supports automation; delivery receipts are separate and returned after writing. REFINED means functional clarity, not permission to implement. See [output contract](references/output-contract.md).

## Validation

See [behavioral test scenarios](tests/scenarios.md). These include fixed prompts, scripted answers and expected observations; execution against supported agents is still required. No runtime compatibility or quality guarantee is claimed before testing.
