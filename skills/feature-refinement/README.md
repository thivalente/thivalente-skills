# Feature refinement

A portable Agent Skill for clarifying software requirements before technical planning. It investigates business rules, architecture impact and applicable legal/security risks, researches meaningful benchmarks, and resolves material uncertainties. It does not implement code or require a repository, tracker or other skill.

## Installation

Copy the entire feature-refinement folder (including references and assets) into your agent's supported skill location. Consult the host's installation instructions. Invoke by name or ask the agent to refine a requirement. No scripts, credentials or external service are required.

## Standalone use

> Use feature-refinement to refine this requirement: [description]. Read the supplied product and architecture documents. Return the refined requirements in Markdown.

The skill discovers relevant context. When clarification is needed, it uses guided-discovery if installed; otherwise the agent clarifies naturally. No configuration file or other skill is required. Set interview_skill: null to disable interview skills.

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

Guided-discovery is optional and detected through the host's installed skills. If clarification is needed, it is used by default. Explicit interview_skill: null disables it; an explicit trusted skill name or readable reference may select another interviewer. Feature-refinement supplies the objective, scope, evidence, domain concerns, language and restrictions. The selected interviewer conducts its own discovery and interview, including its own question planning and state. Feature-refinement then consolidates the findings and assesses readiness. If the host loads skill instructions in the main session, follow them there; do not claim a separate interactive agent. If the default skill is absent, clarify naturally. If an explicit selection fails or the interview cannot proceed within user permissions, explain briefly and continue naturally, preserving verified answers. No temporary writes without permission.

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
