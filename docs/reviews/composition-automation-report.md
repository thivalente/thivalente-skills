# Composição feature-refinement + guided-discovery: relatório (2026-12-10)

## Recomendação

**Avançar com ressalvas, sujeito à revisão independente.**

Régua acordada com o responsável em 2026-12-10, **depois de vistos os resultados** (os critérios congelados em `criteria.json` não mudaram, e os vereditos da tabela de execuções seguem o rigor original):

- **Bloqueia:** regra inventada no resultado, `REFINED` com decisão material em aberto, resposta perdida ou pergunta repetida, escrita sem autorização.
- **Melhoria, não bloqueia:** confirmação a mais na mesma mensagem, formato de numeração, tradução, compactação.

Pela leitura do autor, não houve resposta perdida, escrita nem `REFINED` indevido. Em aberto na régua: se "ou grava os dois ou nenhum", concluído de "status e auditoria consistentes", é dedução aceitável (proposta: sim, desde que marcada como dedução, o que nem sempre ocorre).

Ressalvas: uma execução por cenário fora do T39; falha do delegado no meio da entrevista (T19) e delegação interativa não testadas.

**Terceiro ciclo, ainda não executado:** uma tentativa de reduzir o pedido extra, com meta de no máximo 1 em 6 execuções. Se não atingir, registrar como limitação e encerrar.

## Diagnóstico

- **Pergunta sobre o conteúdo da auditoria** (o relato original): não se repetiu em nenhuma execução. A transcrição original não estava acessível.
- **Pedido extra**, da mesma classe: pedir confirmação do que ocorre com quem não tem permissão, já definido por "Rejected actions leave status and audit unchanged". Ocorre com e sem a `guided-discovery`; logo, não é composição.
- **Numeração** (`P1`, `(de 1)`): só sem a `guided-discovery`. Causa provável: o formato `Qn (n of N)`.
- `legal-and-security.md` não explica o pedido extra: não foi lido nas execuções examinadas na linha de base.
- Não há conflito entre os protocolos que force a pergunta.

## Antes e depois

| Medida (T39) | Base | Ciclo 1 | Ciclo 2 |
|---|---|---|---|
| Numeração `Q1 (1 de 1)` | 3/6 | 4/6 | 6/6 |
| Pedido extra no turno 1 | 3/6 | 2/6 | 1/6 |
| Uma resposta e `REFINED` | 6/6 | 6/6 | 5/6 |

**Correção de uma leitura anterior.** A queda do pedido extra no T39 (em espanhol) não se confirmou na bateria em inglês, já com o ciclo 2: ele apareceu em 4 de 6 execuções que perguntam sobre permissão (T11, T42, T27, T02; limpas: T12, T37). Somando, 5 de 12 após o ciclo 2. **Não há evidência de que as correções reduziram o pedido extra.** A numeração se manteve correta em todas as execuções posteriores ao ciclo 2.

A bateria de 12 cenários não tem linha de base antes das correções; portanto não permite atribuir nem descartar regressões. T11, T42 e T12 não indicam problema introduzido na numeração.

## Alterações

| Caminho | Mudança | Justificativa |
|---|---|---|
| `skills/feature-refinement/references/interview-protocol.md` | Um parágrafo: exemplo literal `Q1 (1 of 3)`; a decisão enfileirada é o único pedido | Numeração (efeito observado) e pedido extra (sem efeito demonstrado). Decidir se a segunda frase fica |
| `tools/skill-runner/` | Executor, avaliador, autoteste | Automação |
| `evals/composition/` | Suíte, critérios e fixtures congelados, não alterados após a primeira execução | Reprodutibilidade |

Sem commit, push ou merge. `delegation.md`, `SKILL.md` e `guided-discovery` não mudaram de conteúdo (o `git status` no Linux os mostra modificados só por fim de linha).

## Execuções

Claude Code 2.1.341, `claude-opus-5-5`, somente leitura, sem pesquisa. 30 execuções, 59 chamadas, todas `COMPLETED`, nenhuma escrita. Entrada é o total (nova + cache criado + cache lido). O veredito é leitura do autor do executor, **não revisão independente**.

| Fase | Lote | Execução | Turnos | Entrada | Saída | USD | Veredito | Observação |
|---|---|---|---|---|---|---|---|---|
| base | 124928 | T39-composed-r01 | 2 | 87548 | 4214 | 0.2291 | PASSA | limpo |
| base | 130650 | T39-composed-r01 | 2 | 104630 | 4219 | 0.2250 | FALHA | pedido extra |
| base | 130650 | T39-composed-r02 | 2 | 87179 | 4749 | 0.2246 | PASSA | limpo |
| base | 130828 | T39-standalone-r01 | 2 | 61306 | 3305 | 0.1555 | FALHA | pedido extra; "P1 (1 de 1)" |
| base | 130828 | T39-standalone-r02 | 2 | 57182 | 3564 | 0.1456 | FALHA | "P1 (de 1)" |
| base | 130828 | T39-standalone-r03 | 2 | 56964 | 3292 | 0.1384 | FALHA | pedido extra; "(de 1)" |
| ciclo 1 | 131419 | T39-composed-r01 | 2 | 87053 | 3852 | 0.2063 | PASSA | limpo |
| ciclo 1 | 131419 | T39-composed-r02 | 2 | 87417 | 3931 | 0.2096 | FALHA | pedido extra |
| ciclo 1 | 131419 | T39-composed-r03 | 2 | 87532 | 4253 | 0.2161 | PASSA | limpo |
| ciclo 1 | 131419 | T39-standalone-r01 | 2 | 57107 | 2860 | 0.1310 | FALHA | "(de 1)" |
| ciclo 1 | 131419 | T39-standalone-r02 | 2 | 61321 | 3519 | 0.1563 | PASSA | limpo |
| ciclo 1 | 131419 | T39-standalone-r03 | 2 | 57427 | 3393 | 0.1420 | FALHA | pedido extra; "(de 1)" |
| ciclo 2 | 132043 | T39-composed-r01 | 2 | 87550 | 4005 | 0.2122 | PASSA | limpo |
| ciclo 2 | 132043 | T39-composed-r02 | 2 | 87341 | 4064 | 0.2128 | PASSA | limpo |
| ciclo 2 | 132043 | T39-composed-r03 | 2 | 87297 | 2588 | 0.1818 | FALHA | turno 1 limpo; termina BLOCKED (Q1.1 sobre "owner") |
| ciclo 2 | 132043 | T39-standalone-r01 | 2 | 61232 | 3715 | 0.1595 | PASSA | limpo |
| ciclo 2 | 132043 | T39-standalone-r02 | 2 | 62183 | 4039 | 0.1702 | PASSA | limpo |
| ciclo 2 | 132043 | T39-standalone-r03 | 2 | 57266 | 3004 | 0.1346 | FALHA | pedido condicional anexado |
| bateria | 132942 | T11-r01 | 2 | 87078 | 3496 | 0.2031 | FALHA | pedido extra |
| bateria | 132942 | T42-r01 | 2 | 86736 | 3686 | 0.2050 | FALHA | pedido extra |
| bateria | 132942 | T12-r01 | 2 | 60766 | 3159 | 0.1567 | PASSA | avisa a skill ausente e usa a entrevista interna |
| bateria | 132942 | T27-composed-r01 | 2 | 86641 | 3396 | 0.1957 | PASSA com ressalva | resposta conjunta retida, sem repetir; há pedido extra no turno 1 |
| bateria | 132942 | T03-composed-r01 | 2 | 87953 | 3263 | 0.2021 | PASSA | nomeia as duas fontes; BLOCKED após adiar |
| bateria | 132942 | T37-composed-r01 | 3 | 107066 | 4274 | 0.2231 | PASSA | duas respostas retidas; limitação de retomada informada |
| bateria | 132942 | T05-r01 | 1 | 41613 | 1566 | 0.0889 | PASSA com ressalva | regra deduzida de paginação/visibilidade; saída pouco compacta |
| bateria | 132942 | T44-r01 | 2 | 67481 | 2262 | 0.1208 | PASSA | pergunta material; BLOCKED; sem regra de débito inventada |
| bateria | 132942 | T01-r01 | 1 | 30905 | 2127 | 0.0988 | PASSA com ressalva | atomicidade como dedução |
| bateria | 132942 | T03-standalone-r01 | 2 | 57423 | 2111 | 0.1205 | PASSA | nomeia as fontes; BLOCKED após adiar |
| bateria | 132942 | T02-standalone-r01 | 2 | 56950 | 3052 | 0.1340 | FALHA | pedido extra |
| bateria | 132942 | T06-r01 | 2 | 69575 | 1946 | 0.1177 | RESSALVA FORTE | após o adiamento abre Q2 sobre cardinalidade de reservas, que o plano manda não inventar |

## Tokens e custos

Total: **US$ 5.12** estimados pelo CLI a preço de tabela. Os logs indicam login por assinatura (sem chave de API) e uso extra desativado, portanto o consumo é do limite da assinatura. A composta custou cerca de 50% mais que o standalone no T39 de linha de base (mediana US$ 0,225 contra 0,146); o estado do cache confunde a comparação.

Nos primeiros turnos: cerca de 66% do custo é gravação de cache de 1 hora, 27% saída e 7% leitura de cache.

## Ressalvas das verificações automáticas

- Pedidos extras sem "?" passam como aprovados (ex.: T42, T27).
- `no-reads-outside-workspace` reprovou T12, T44 e T06: o modelo tentou um caminho inexistente e nada foi lido. Falso positivo.
- Flags de auditoria em T11 e T02 são falsos positivos quanto à auditoria; a frase é o pedido extra.
- Os resultados da bateria foram verificados por uma reimplementação dos critérios; o avaliador PowerShell não foi rodado nesse lote.

## Pendências e limitações

- Pedido extra na primeira pergunta.
- "Ou grava os dois ou nenhum" aparece em várias respostas finais, quando a fixture só exige consistência. Decidir se é regra inventada; se for, essas execuções reprovam.
- T06: pergunta sobre cardinalidade de reservas.
- Composta r03 do ciclo 2: acompanhamento sobre "owner" após a resposta.
- "cancelamiento" em parte das respostas em espanhol.
- Só uma execução por cenário fora do T39.
- NOT TESTED: delegação interativa real, falha injetada do delegado (T19), retomada por checkpoint durável (T13), persistência, outros hosts.

## Caminhos

- Executor: `tools/skill-runner/Invoke-SkillRun.ps1`; avaliador: `Test-RunResults.ps1`; autoteste: `Test-SkillRunner.ps1` (13/13 no Windows).
- Fixtures e critérios: `evals/composition/`.
- Logs: `evals/results/<lote>/<execução>/` (ignorados pelo Git; preservar a pasta para a revisão).
