# Issues

`/issues` entry for a project's active issue register: list it (read-only), execute one or several selected issues, or every eligible issue with `All`. Eligibility, order, dependencies, blocks and deferrals are decided by the package module `issues.mjs`; the skill executes the plan with the project's existing workflow and records status changes in the register, which is the progress record.

Installation follows the Harness bundle (`tools/install.mjs`). The skill uses `harness.installation` from `.agents/project.json`; the register path is `issues.register` or `docs/ISSUES.md`.
