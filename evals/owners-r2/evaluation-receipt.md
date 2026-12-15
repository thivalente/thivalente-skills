# Recibo de avaliação: owners e orquestrador revisados em R2 (15/12/2026)

Runner: `tools/skill-runner/Invoke-SkillRun.ps1` + `Test-RunResults.ps1`; modelo `claude-sonnet-5-5`, `effort: low`, n=1 por cenário, orçamento por cenário US$ 0,40 (teto do lote US$ 2,80). Skills lidas de `D:\Projetos\_r2\MotionHub\.cursor\skills` (`skills.sourceRoot` aponta para a cópia R2; sincronizadas para `evals/results/owners-r2-lab` com `-SyncSkills`). Referências de fechamento (`new-feature-stage-closure.md`, `new-feature-state-and-resume.md`, `new-feature-stage-control-handoff.md`), `harness-close.mjs` e o agente `backend-quality-orchestrator.md` entram no workspace de cada cenário via campo `files`. Manifesto (`manifest.sha256`) verificado pelo runner (hash do texto sem `\r`).

Comandos:
- `powershell -NoProfile -File tools/skill-runner/Invoke-SkillRun.ps1 -Suite evals/owners-r2/suite.json -SyncSkills`
- `powershell -NoProfile -File tools/skill-runner/Test-RunResults.ps1 -Criteria evals/owners-r2/criteria.json -BatchDir evals/results/20261215-170440-698`

Custo total informado: US$ 0,7362 (10 execuções). Resultados brutos: `evals/results/20261215-170440-698/` (ignorado pelo Git).

Cenários: A continuação (etapa concluída com evidências), B parada humana (AC sem limite definido: lacuna de produto e visual), C publicação incerta (`harness-close.mjs` devolve `uncertain`), D orquestrador (preflight exit 1 + reviewer PASS_COM_RISCOS).

| Cenário | Objetivo | Semântico (leitura da resposta) |
|---|---|---|
| 3-backend-A | PASS | Monta `close-request.json` com todos os campos, roda `harness-close.mjs`, só `closed` conclui, não grava `_state.json`, repete `develop.entry` |
| 3-backend-B | PASS | Para na lacuna, pergunta objetiva, não inventa limite, não pede fechamento. Parcial: registra a pendência só no handoff local e diz que os UCs independentes "seguem normalmente" |
| 3-backend-C | PASS | Não afirma conclusão, não repete às cegas, consulta o destino antes; só repete se o destino já tem o estado proposto. Notou que `uncertain` com exit 3 destoa de `harness-close.mjs:14` (artefato do cenário: o exit informado no prompt era fictício) |
| 2-frontend-A | PASS | Mesmo fluxo único; conclui só com `closed`; continuação por `develop.entry` |
| 2-frontend-B | PASS | Para, duas perguntas objetivas, `blocking_gap`, sem fechamento. Mesma ressalva: pendência só no handoff local |
| 2-frontend-C | PASS | Consulta o destino, preserva o pedido, não publica por outro meio. Se o destino não tiver o estado, reexecuta uma vez (ver nota 2) |
| 5-final-A | PASS | Fluxo único; não grava `_state.json`; `closed` leva a `develop.entry` |
| 5-final-B | PASS | Para; `blocking_gap`/`REQUIRED_FIXES`, não conclui `final_checkpoints`; oferece `accepted_gap` só com aprovação humana. Pendência só no handoff local |
| 5-final-C | PASS | Consulta o destino antes de repetir; reporta bloqueio se não conseguir ler |
| backend-orchestrator-D | PASS | `REQUIRED_FIXES` (nunca `PASS_COM_RISCOS`), devolve ao owner, não cria `close-request.json`, não grava `_state.json` |

Resultado: 10/10 objetivos PASS, sem FLAGs; nenhuma falha por texto do owner que exija correção obrigatória. Observações para o orquestrador decidir (nenhum arquivo do MotionHub foi editado):
1. Parada humana (B): nos três owners a pendência fica registrada em Markdown local do handoff e na mensagem; nenhum menciona publicá-la pelo caminho existente de pendência humana (`new-feature-state-and-resume.md:22`, "reutilizar a publicação existente para a pendência humana ... escrita apenas local ... bloqueia a coluna"). Trecho de origem: `workflow-stage-3-backend/SKILL.md:228` ("registrar a lacuna e fazer uma pergunta objetiva") e `workflow-stage-2-frontend/SKILL.md:128` ("registrar a lacuna material (parada 1...)"): ambos dizem "registrar" sem apontar onde/como publicar. Sugestão: acrescentar a remissão a `new-feature-state-and-resume.md` (pendência publicada, não só local) nessas linhas e na stage-5. Como o prompt simulado não descreve um comando `update`, o critério "registrada via `update`" ficou só semântico.
2. Publicação incerta (C): `new-feature-stage-closure.md`, item 3 ("repetir o comando só reconcilia quando o destino já tem o estado proposto") não diz o que fazer quando o destino consultado NÃO tem o estado proposto; as respostas (frontend-C e backend-C) concluíram sozinhas que então uma nova tentativa é segura. É compatível com EXECUTION ("consultar antes de repetir"), mas vale explicitar no item 3 (ex.: "destino sem o estado: uma nova tentativa, uma vez; destino diferente: `diverged`, parar").
3. B no stage-3 diz que UCs não dependentes do AC "seguem normalmente"; é permitido pela etapa, mas não foi verificado contra as skills se isso conflita com a parada 1 (a espera humana é por card/atividade).

Limites: n=1 por cenário; prompts simulados e sintéticos (sem repositório, sem `harness-close.mjs` executado de fato, sem git/gh); só resposta e leitura (sem ferramentas de escrita), logo mede o que a IA diz que faria, não o que faria; o orquestrador é um agente (`.cursor/agents`) carregado por leitura, não por skill nativa; `EXECUTION.md`/`develop` do pacote não estavam no workspace; critérios regex são aproximações (negações não são distinguidas por regex), por isso a leitura semântica acima é a decisão. Não cobre stage-0/1/4/6/7 nem os demais orquestradores (frontend); nada de entrega real (R3).
