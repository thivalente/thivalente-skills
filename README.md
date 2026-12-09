# thivalente-skills

Reusable agent skills.

## Structure

Each skill lives in its own folder:

`skills/<skill-name>/SKILL.md`

## Available skills

- **guided-discovery** — clarifies an open topic through a finite, evidence-based sequence of questions, with a temporary handoff and a final synthesis.

- **[feature-refinement](skills/feature-refinement/README.md)** — evidence-based functional refinement with optional skill composition and configurable delivery.

## Installation

Copy the entire skill folder, including its references and assets, into a skill directory supported by your host. Consult the current installation instructions for [Codex](https://developers.openai.com/codex/skills), [Cursor](https://cursor.com/docs) or [Claude Code](https://code.claude.com/docs/en/skills). Host-specific discovery and delegation capabilities vary; check the relevant skill README.

## Language

`guided-discovery` follows the language explicitly defined in the initial
prompt. If none is defined, it uses the predominant language of that prompt.

## License

MIT. See [LICENSE](LICENSE).
