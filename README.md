# thivalente-skills

Reusable agent skills.

## Structure

Each skill lives in its own folder:

`skills/<skill-name>/SKILL.md`

## Available skills

- **[develop](skills/develop/README.md)** — unique `/develop <CARD>` entry: instructs the AI to execute the activity the runtime indicates and return to the entry; lifecycle and stops belong to the checkpoint and EXECUTION.

- **[feature-refinement](skills/feature-refinement/README.md)** — evidence-based functional refinement with optional skill composition and configurable delivery.

- **[issues](skills/issues/README.md)** — `/issues` entry for the active issue register: read-only listing, execution of selected issues or `All`, with eligibility, order and status recorded by the package module `issues.mjs`.

- **guided-discovery** — clarifies an open topic through a finite, evidence-based sequence of questions, with a temporary handoff and a final synthesis.

## Installation

The Harness workflow uses one canonical local bundle for every host. Norms in `harness/norms/` are generated from the official `thivalente/Harness` commit listed in `harness/manifest.json`; never edit them manually here.

1. Maintainer: `node tools/sync-harness.mjs <Harness-checkout> <full-commit>` reads committed source blobs and generates the bundle.
2. Installer: `node tools/install.mjs <canonical-local-directory>` copies the bundle and skills and records their hashes. Unmanaged or locally modified destinations are preserved and rejected, never overwritten. A removed-file update uses a new empty destination and deliberate rebinding.
3. Project configuration identifies that directory, required source revision and exact skill path. All hosts read the same installation; do not pick another same-named copy. Run the bundle runtime bootstrap to verify integrity before work. Update deliberately and record the revision per execution.

The local installation does not require network to read norms, but tracker and AI calls may still need connectivity. Existing host-specific installations are not deleted by the installer.

## Language

`guided-discovery` follows the language explicitly defined in the initial
prompt. If none is defined, it uses the predominant language of that prompt.

## License

MIT. See [LICENSE](LICENSE).
