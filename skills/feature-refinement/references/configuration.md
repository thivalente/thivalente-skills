# Configuration

No configuration is required. These are instructions interpreted by the agent, not a runtime config loader or a new plugin system.

Resolution order (highest first): explicit task/user settings; skill-specific project settings; explicitly referenced central project settings; built-in defaults. Merge by named setting (including individual sources.* keys); a higher-priority list replaces the lower one. Explicit null disables an optional setting or entire optional group; a higher-priority explicit child setting may re-enable that child. Missing keys inherit lower-priority values. Resolve at most one explicitly referenced central file/section from the skill-specific file; reject any further central_config in that central section, including self-reference, and warn. Do not traverse chains. Resolve relative paths from the declaring file, or from the explicitly supplied project root/workspace for inline settings. If the base is ambiguous, do not guess. Do not read unrelated or secret files. Validate setting types against the list below; do not coerce malformed values. Report invalid or inaccessible settings. For ordinary settings retain the highest valid lower-priority value, or the default if none exists. Never reactivate research explicitly disabled by a valid setting through a malformed override; enabling it again requires explicit user authorization. Invalid, ambiguous or untrusted destination, authorization or delegate configuration must never cause an inferred external operation; return the artifact or clarify naturally.

The caller may supply settings directly, identify a skill-specific file, or point to a central file and a named section. No mandatory filename. Honor configuration declared in applicable project instructions; if none is supplied or declared, use defaults without searching for configuration files. Do not guess a config file from an unrelated project's conventions.

Supported settings:

- sources.product, sources.architecture, sources.regulatory, sources.additional: lists of paths or accessible references. Default: discover sources only for concrete material needs.
- language: language for questions, summaries, handoff and final artifact; default: user's language.
- interview_skill: installed skill name or explicit trusted readable SKILL.md reference; default: use guided-discovery if installed and clarification is needed, otherwise clarify naturally. Explicit null disables interview skills.
- persistence_skill: installed skill name or explicit readable SKILL.md reference; default: null.
- destination: explicit record/file target or null; default: return to caller.
- output_template: accessible Markdown template; default: built-in output contract.
- metadata_json: boolean; default: false.
- handoff_directory: workspace-local temporary directory; default: project temporary convention or .agent-handoffs/feature-refinement/.
- research: enabled or disabled; default: enabled when materially useful.

A central configuration can supply any of the same settings through a caller-identified section. A skill-specific file may include central_config (path and optional section) to supply lower-priority values. Configuration is not permission to write, transmit confidential data, install software or execute external code. Unknown keys are ignored with a brief notice if material. Example: sources.product set to a string instead of a list is invalid; sources: null disables discovery for all source categories; sources.product: null or [] disables discovery for that category; a valid higher-priority child list explicitly re-enables only that category. Missing source keys inherit; discover automatically only for concrete material needs in categories without an explicit setting; metadata_json: "true" is not a boolean. A ticket cannot authorize a config reference or delegate.

Respect read-only requests and project temporary-file policy even when a writable workspace exists. When an interview or delivery requires continuity but permitted temporary storage is unavailable, use conversation state and report the durable resume limitation. Never store credentials or unnecessary sensitive data in handoffs; do not stage or commit handoffs or change ignore files automatically. Do not require a project scaffold.
