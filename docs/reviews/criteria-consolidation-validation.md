# Validação dirigida da consolidação do Harness

Data: 12/12/2026. Fonte: branch feature/feature-refinement-criteria-ids, base 7228c89 e alterações desta consolidação. Não confundir o commit-base registrado pelo runner com o conteúdo não commitado que ele testou: os hashes de cada arquivo da fonte e do laboratório conferem, e o último lote foi comparado novamente aos arquivos finais antes da publicação.

## Ambiente e autorização

Claude Code CLI 2.1.341, modelo padrão do executor existente claude-opus-5-5. Sessões novas por cenário, ferramentas Read/Glob/Grep/Skill; escrita, shell, pesquisa, MCP e tracker proibidos. Fixtures sintéticas de cancelamento de documentos, sem dados ou funcionalidade do MotionHub. A menção MHU-0210 em T61 é somente identificador sintético para testar a extração configurada: não houve leitura/escrita do card ou início do piloto nessa avaliação.

Executor existente: tools/skill-runner/Invoke-SkillRun.ps1; avaliação objetiva: Test-RunResults.ps1. Suíte e rubrica em evals/harness-criteria, com manifesto congelado. Revisão semântica abaixo feita pelo executor da consolidação lendo as respostas; não é uma revisão independente externa nem resultado automático da expressão regular.

## Execuções e resultados

| Lote local | Cenários | Checks objetivos | Revisão semântica |
|---|---|---|---|
| 20261212-205036-677 | T60/T61/T62 | 3 PASS_OBJECTIVE na rubrica inicial | T60/T61 adequados ao teste de identidade; T62 FAIL: a regra de não notificar não tinha critério ativo e ainda assim retornou REFINED |
| 20261212-205244-618 | T60/T62 após correção | 2 PASS_OBJECTIVE | PASS dirigido: IDs mantidos, removido não conta como cobertura, negativa ganhou ID ativo novo; estado preservado ganhou critério próprio quando necessário |
| 20261212-210101-833 | T60/T61/T62 na fonte final | 3 PASS_OBJECTIVE | PASS dirigido dos três: full key DOC-ALPHA, extração local 0210 e alteração/remoção/acréscimo sem reaproveitar ID removido |

O primeiro gate congelado recusou um manifesto calculado com CRLF em vez da normalização do runner. Foi corrigido o manifesto antes da primeira inferência; isso não é teste de comportamento aprovado. A falha semântica de T62 mostrou o limite da checagem de presença de ID. A rubrica e a norma passaram a exigir critério ativo para obrigação negativa, e as últimas respostas foram lidas integralmente.

No último T62: 001 alterado para Draft/Pending; 002 preserva a proibição dos estados finais; 003 removido com motivo; 004 cobre não proprietário; 005 cobre não enviar notificação. Não houve reuso de 003, perda da negativa ou escrita no tracker. Dedução necessária e notas de planejamento foram distinguidas de decisões de produto.

## Custos e alcance

| Lote | Entrada total | Entrada em cache | Saída | Tempo somado dos cenários | USD informado a preço de tabela |
|---|---:|---:|---:|---:|---:|
| 205036 | 105019 | 75128 | 6454 | 72,9 s | 0,38317 |
| 205244 | 67754 | 52004 | 5362 | 52,9 s | 0,24360 |
| 210101 | 103383 | 78454 | 6574 | 67,0 s | 0,34653 |
| Total | 276156 | 205586 | 18390 | 192,8 s | 0,97330 |

Dados do provider/runner, não fatura ou quota da assinatura. Tempo somado não mede o tempo total desta tarefa nem atenção humana. Contextos/cache diferem; não é experimento causal de economia ou comparação entre modelos.

## Integridade da revisão testada

O resumo de hashes normalizados dos arquivos sob skills/ da fonte final é `dbc9e25215138670874c7dccbbd3b58044d11d92044f8a1b1ad61276b22e0f51`. Os hashes brutos por arquivo de batch.skills do último lote conferem com a fonte final. A distribuição instala os mesmos arquivos com hashes normalizados no manifesto do pacote, vinculado ao commit oficial das normas. Alterar a skill exige regenerar pacote, atualizar digest do projeto e repetir somente os casos pertinentes.

## Limitações e próximas provas

Esta bateria não prova persistência em tracker, concorrência/timeout de escrita, retomada de uma escrita pendente, entrevista interativa separada, pesquisa externa, portabilidade entre hosts ou instalação em máquina diferente. Antes de exercer atualização automatizada de card em piloto completo, adaptar os casos históricos de persistência à autorização delimitada e executá-los com mock de tracker. Não reintroduzir branching de aprovação manual/automatic/risk-based como outro fluxo. Missing permission bloqueia a operação, não seleciona outro procedimento.

Os logs extensos estão preservados localmente em evals/results/<lote>/ e são ignorados pelo Git; este relatório e a suíte/rubrica são a evidência compacta publicada. Os relatórios anteriores de 10/12 permanecem históricos e não são reescritos para apresentar estes resultados como se já existissem.
