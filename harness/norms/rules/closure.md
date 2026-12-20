# Stage closure and persistence (single contract)

> Loaded by every stage owner. Implementation (`tools/close.mjs`, gates): [reference/code-contracts.md](reference/code-contracts.md).

One closure-result contract holds for assisted and controlled modes and for every owner:

1. The owner finishes its activity and **requests** the transition with verifiable evidence (receipts, gate references, artifacts). It does not decide the next activity and does not own the lifecycle.
2. The runtime validates identity, state, order, references and the expected checkpoint revision and authorizes or refuses the transition. Validation is structural: it does not prove semantic sufficiency nor replace gate checking by the owner and the reviewer.
3. The project/provider adapter publishes and **confirms** the checkpoint at the real destination, with readback; an uncertain write is consulted before repeating. The destination is the marker on the card before the branch and the checkpoint on the branch afterwards. There is no distributed atomicity: without conditional write, use confrontation/readback, preserve external change and suspend on divergence.
4. In controlled mode, the coordinator records in the journal **before** the effect the owner's launch and the observed result afterwards. Closure itself uses no journal in either mode: protection against repeating the effect is destination readback (item 3).
5. Only then the stage enters `completed`. A local-only file, failed or uncertain publication and presence of Markdown do not complete a stage nor release a human wait.
