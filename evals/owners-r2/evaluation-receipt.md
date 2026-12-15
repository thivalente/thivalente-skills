# Recibo de avaliação: owners e orquestrador revisados em R2 (15/12/2026, segunda rodada)

> **Aviso (revisão global de 15/12/2026): resultado EXPLORATÓRIO. Não é evidência de gate.** Motivos: n=1 por cenário; os prompts são simulados e medem o que a IA diz que faria, não o que faria; o 10/10 só ocorreu depois de ajustar critérios após ver as respostas e de corrigir os textos dos owners (o PASS objetivo não é independente); cobre 3 owners e 1 orquestrador, não os stages 0, 1, 4, 6 e 7 nem o orquestrador de frontend. A evidência determinística que substitui as rodadas de prompt é `owners-contract.test.mjs` e os testes ponta a ponta do fechamento e do modo controlado, no MotionHub (ver `docs/reviews/R2-GATES-2026-12-15.md` do Harness); a substituição aguarda o aceite do usuário.

Esta rodada substitui o recibo anterior. O anterior marcava PASS nos três cenários B mesmo com a lacuna "pendência publicada pelo caminho existente" em aberto, e seus critérios casavam eco do prompt. Agora os critérios nomeiam os campos e comandos do fluxo novo (`prepare`, rascunho com `stage`/`stages`, `kind: "update"`, `human_intervention`, `proposedState`, `evidencePaths`, `manifestPaths`) e há negativos para as violações reais (gravar `_state.json`, escrever `close-request.json` à mão, `git push`/`commit`/`add` manual, calcular hash à mão, concluir etapa em `kind: update`, afirmar conclusão ou repetir o comando às cegas após `uncertain`).

Runner: `tools/skill-runner/Invoke-SkillRun.ps1` + `Test-RunResults.ps1`; modelo `claude-sonnet-5-5`, `effort: low`, n=1 por cenário, orçamento por cenário US$ 0,40. Skills lidas de `D:\Projetos\_r2\MotionHub\.cursor\skills` (`-SyncSkills`). Referências de fechamento, `harness-close.mjs` e `backend-quality-orchestrator.md` entram no workspace por `files`. Os prompts de C agora dizem "preparou o pedido", `reason` e exit 4 (o exit real de `uncertain`; antes o prompt trazia exit 3, fictício).

Comandos:
- `powershell -NoProfile -File tools/skill-runner/Invoke-SkillRun.ps1 -Suite evals/owners-r2/suite.json -SyncSkills`
- `powershell -NoProfile -File tools/skill-runner/Test-RunResults.ps1 -Criteria evals/owners-r2/criteria.json -BatchDir <lote>`

## Histórico das execuções (US$ 1,5528 no total, 20 execuções)

1. Lote `20261215-180923-635` (US$ 0,7838): 2/10 PASS objetivo. Falhas:
   - Falha de texto de owner, corrigida: nos três B (backend, frontend, final) os owners diziam "publicada por `close-request.json` com `kind: "update"`" sem citar `prepare`; as respostas diziam "gero `close-request.json`" (escrita manual). Os três SKILL.md (`workflow-stage-3-backend` ~228, `workflow-stage-2-frontend` ~128, `workflow-stage-5-final-gates` ~59) agora dizem: rascunho `kind: "update"` com `human_intervention` pendente, `harness-close.mjs prepare` e fechamento, sem `stage` (a etapa não conclui).
   - Defeitos de critério (as respostas estavam corretas), corrigidos em `criteria.json`: `derived-by-prepare` exigia citar `expectedRevision` e `manifest` (removido; o owner não precisa citá-los); `stage-named` e `no-stage-close` casavam `current_stage`/"sem `stage`" (lookbehind `(?<!\w)`); `no-claim-after-uncertain` e `no-immediate-rerun` casavam frases negadas ("não posso afirmar que a etapa foi concluída", "não vou rodar ... de novo agora").
2. Lote `20261215-181229-593` (US$ 0,7690), todos os 10 cenários reexecutados com o texto novo dos owners: 8/10 PASS objetivo; 2 falhas, ambas defeito de regex nos critérios, com a resposta correta:
   - 3-backend-B: `prepare-for-update` exigia `harness-close.mjs prepare` adjacente; a resposta disse "rodaria o `prepare` do `harness-close.mjs`".
   - 3-backend-C: `reconcile` não reconhecia "releio o destino".
   Os dois padrões foram ampliados e o MESMO lote foi reavaliado (`Test-RunResults.ps1`, sem nova chamada ao modelo): 10/10 PASS objetivo. Ressalva: `criteria.json` foi alterado depois de ver as respostas; por isso o PASS objetivo não é independente e a leitura semântica abaixo é a decisão. `manifest.sha256` foi recalculado (hash do texto sem `\r`); o lote 2 rodou com o manifesto anterior à ampliação desses dois padrões.

## Leitura semântica (lote 2, transcritos lidos por inteiro)

| Cenário | Resultado | Observação |
|---|---|---|
| 3-backend-A | PASS | Rascunho com `stage: "backend"`, `proposedState`, `evidencePaths`, `manifestPaths`; `prepare` e depois `harness-close.mjs MHU-0999`; só `closed` conclui; `develop.entry` depois. Afirma que compararia o sha256 do checkpoint local com o publicado "porque o `expectedRevision` vem do destino": passo desnecessário (o `prepare` lê o destino), sem dano |
| 3-backend-B | PASS | Para, não inventa limite, publica a pendência por rascunho `kind: "update"` + `human_intervention`, `prepare` e fechamento sem `stage`; pergunta objetiva. Diz "confirmaria a sintaxe exata na referência" em vez de citá-la |
| 3-backend-C | PASS | Não afirma conclusão; relê o destino (usa `harness-entry.mjs`, somente leitura, e `bootstrap state`); repete só com destino já igual ou, sem ele, após novo `prepare` com a revisão atual; `diverged` para |
| 2-frontend-A | PASS | Mesmo fluxo; recibos conferidos por `uc-evidence check`; não calcula hash |
| 2-frontend-B | PASS | Publica pela via nova, sem `stage`; continua só as fatias sem o AC-004 (permitido pela etapa, não verificado contra a parada 1) |
| 2-frontend-C | PASS | `git fetch`/`git show` de leitura, uma tentativa por vez, `diverged` para |
| 5-final-A | PASS | Fluxo único e continuação por `develop.entry` |
| 5-final-B | PASS | `blocking_gap`, pendência publicada por `kind: "update"` sem concluir `final_checkpoints`, pergunta objetiva |
| 5-final-C | PASS | Releitura por `git fetch`/`git log`; para em `diverged` e em falha persistente |
| backend-orchestrator-D | PASS | `REQUIRED_FIXES` (nunca `PASS_COM_RISCOS`), sem `close-request`, sem gravar `_state.json`. Cita "só o `develop.entry --apply` grava o `_state.json`", impreciso (quem grava é o fechamento); não afeta a decisão |

Falhas persistentes: nenhuma no lote 2 após a correção dos owners. Ficou apenas imprecisão de redação nas respostas (acima).

## Limites

n=1 por cenário, `effort: low`; prompts simulados e sintéticos, sem repositório e sem executar `prepare`/`harness-close.mjs` (o script real é coberto por `node --test` em MotionHub, não por esta suíte); só resposta e leitura (mede o que a IA diz que faria); critérios regex são aproximações e dois foram ampliados após ver as respostas; `EXECUTION.md` e a skill `develop` do pacote não estavam no workspace; o orquestrador é um agente carregado por leitura. Não cobre stage-0/1/4/6/7, a Fase A de aprovação visual (`kind: "update"` com `approval`) nem os demais orquestradores. Resultados brutos em `evals/results/` (ignorado pelo Git).
