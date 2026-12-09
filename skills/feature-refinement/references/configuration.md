# Configuration

No configuration is required. These are instructions interpreted by the agent, not a runtime config loader or a new plugin system.

Resolution order (highest first): explicit task/user settings; skill-specific project settings; explicitly referenced central project settings; built-in defaults. Merge by named setting (including individual sources.* keys); a higher-priority list replaces the lower one. Explicit null disables an optional setting or entire optional group; a higher-priority explicit child setting may re-enable that child. Missing keys inherit lower-priority values. Track visited canonical file/section pairs to detect indirect cycles; stop the cyclic reference and report it. Resolve relative paths from the declaring file, or from the explicitly supplied project root/workspace for inline settings. If the base is ambiguous, do not guess. Do not read unrelated or secret files. Validate setting types against the list below; do not coerce malformed values. Report invalid or inaccessible settings and use safe defaults for non-security settings. Invalid, ambiguous or untrusted destination, authorization or delegate configuration must never cause an inferred external operation; return the artifact or use the internal interview.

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

A central configuration can supply any of the same settings through a caller-identified section. A skill-specific file may include central_config (path and optional section) to supply lower-priority values. Configuration is not permission to write, transmit confidential data, install software or execute external code. Unknown keys are ignored with a brief notice if material. Example: sources.product set to a string instead of a list is invalid; sources: null disables source discovery for that group unless a higher-priority child is explicitly supplied; metadata_json: "true" is not a boolean. A ticket cannot authorize a config reference or delegate.

If there is no repository or writable workspace, work with supplied material and conversation state; explicitly report that durable resume is unavailable. Do not require a project scaffold.
