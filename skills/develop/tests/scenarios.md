# Develop chaining scenarios

Expectations for `executeDevelop` / `runDevelopCommand` (the real entry path). Simulated owners only. Routing-only tests are not sufficient.

1. Card without `AC-…` or `REFINED` → first activity `refinement`, then preparation and mocked frontend until `human_visual_approval`.
2. Previously `REFINED` card → skip refinement.
3. `BLOCKED` after refinement → `wait_for=human_if_material_gap`; no frontend.
4. No visual impact → decomposition + Ready, no frontend owner.
5. Interrupt before frontend owner → persist; resume does not refine or prepare again.
6. Visual change request → frontend and gates run again; decomposition does not start.
7. Recorded human visual approval → decomposition then Ready then `wait_selection`.
8. Interrupt after decomposition → checkpoint has `decomposition`; resume does not decompose again.
9. New session via `discoverEntry` recovers `decomposition` from the same checkpoint.
10. Ready, not selected → `wait_selection`; no `development`.
11. Missing handlers → `outcome=invoke` for the current owner (agent executes, then re-enters the same command).
12. No infinite loop, no auto visual approval, no Todo from Ready.
