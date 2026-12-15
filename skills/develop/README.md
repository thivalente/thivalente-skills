# Develop

Single `/develop <CARD>` entry for Harness preparation. In assisted mode it instructs the AI to recover state, execute the activity the runtime indicates (refinement, mocked frontend in Analysis, decomposition, Ready) and return to the entry. Lifecycle, next activity and stops belong to the checkpoint, the runtime and EXECUTION, not to this skill. Resume with the same command. Closure goes through the project script `develop.close`; controlled mode is the separate `develop.run` script.

Installation follows the Harness bundle (`tools/install.mjs`). Projects point `harness.develop_skill` at `skills/develop/SKILL.md` in the canonical local package and supply paths/owners in `develop` inside `.agents/project.json`.
