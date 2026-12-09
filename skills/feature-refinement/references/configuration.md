# Configuration

No configuration is required. These are instructions interpreted by the agent, not a runtime config loader or a new plugin system.

Resolution order (highest first): explicit task/user settings; skill-specific project settings; explicitly referenced central project settings; built-in defaults. Merge by named setting; a higher-priority list replaces the lower one. Explicit null disables an optional setting. Never follow a reference recursively without checking for cycles; resolve relative paths from the file declaring them. Do not read unrelated or secret files. Report invalid or inaccessible configuration and use the applicable safe default.

The caller may supply settings directly, identify a skill-specific file, or point to a central file and a named section. No mandatory filename. If none is supplied, inspect relevant project instructions for declared configuration; otherwise use defaults and discover relevant context. Do not guess a config file from an unrelated project's conventions.

Supported settings:

- sources.product, sources.architecture, sources.regulatory, sources.additional: lists of paths or accessible references. Default: discover relevant sources.
- language: output language; default: user's language.
- interview_skill: installed skill name or explicit readable SKILL.md reference; default: null (internal interview).
- persistence_skill: installed skill name or explicit readable SKILL.md reference; default: null.
- destination: explicit record/file target or null; default: return to caller.
- output_template: accessible Markdown template; default: built-in output contract.
- metadata_json: boolean; default: false.
- handoff_directory: workspace-local temporary directory; default: project temporary convention or .agent-handoffs/feature-refinement/.
- research: enabled or disabled; default: enabled when materially useful.

A central configuration can supply any of the same settings through a caller-identified section. A skill-specific file may include central_config (path and optional section) to supply lower-priority values. Configuration is not permission to write, transmit confidential data, install software or execute external code. Unknown keys are ignored with a brief notice if material.

If there is no repository or writable workspace, work with supplied material and conversation state; explicitly report that durable resume is unavailable. Do not require a project scaffold.
