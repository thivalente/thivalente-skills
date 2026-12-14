# Develop

Single `/develop <CARD>` entry for Harness preparation: recover state, run `feature-refinement` when needed, prototype the mocked frontend in Analysis, then continue to decomposition and Ready after human visual approval. Resume with the same command.

Installation follows the Harness bundle (`tools/install.mjs`). Projects point `harness.develop_skill` at `skills/develop/SKILL.md` in the canonical local package and supply paths/owners in `develop` inside `.agents/project.json`.
