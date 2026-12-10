# Validação de feature-refinement + guided-discovery (2026-12-10)

Este documento consolida a validação da composição simplificada entre as duas skills e da integração com cards do GitHub. Ele inclui os testes sintéticos e o primeiro piloto real, feito no MotionHub com o card MHU-0210.

**Estado da etapa:** o piloto real foi aprovado com ressalvas pelo responsável. Testes que não foram executados aparecem como **NÃO EXECUTADO** e não contam como aprovados.

O relatório histórico do ciclo anterior continua em [composition-automation-report.md](composition-automation-report.md), sem alterações. Ele descreve um arquivo (`references/interview-protocol.md`) que foi removido depois, na simplificação. Os números e vereditos daquele relatório continuam válidos para a revisão que ele testou.

## 1. Decisões arquiteturais finais

1. **A guided-discovery conduz a entrevista.** A feature-refinement não tem protocolo de perguntas próprio. Quando há uma lacuna material, ela entrega à entrevistadora o objetivo, o escopo, as evidências, os riscos do domínio, o idioma e as restrições, e depois consolida o resultado e avalia a prontidão.
2. **A entrevista é obrigatória quando há lacuna material.** Lacuna material inclui informação ausente, contradição entre fontes e interpretações divergentes. A skill deve invocar a entrevistadora escolhida explicitamente ou, sem escolha, a guided-discovery instalada, antes de perguntar ao usuário ou devolver BLOCKED. `interview_skill: null` desativa a entrevista. Sem entrevistadora disponível, o agente esclarece por conta própria.
3. **A guided-discovery não mudou.** Ela segue igual à revisão versionada (o SHA-256 de `skills/guided-discovery/SKILL.md` é o mesmo registrado nos lotes v2).
4. **Configuração por arquivos convencionais.** Sem receber caminhos, a skill lê somente `.agents/skills/feature-refinement.json` (específico da skill) e `.agents/project.json` (compartilhado), ambos na raiz do workspace. Ela não procura outros arquivos. Do arquivo compartilhado, usa apenas `language`, `work_items` e `documentation.*`; os caminhos de documentação dizem onde procurar quando houver necessidade concreta, e não devem ser lidos de antemão. A precedência é: parâmetros da execução > arquivo da skill > arquivo compartilhado > padrões.
5. **Cards de trabalho.** Com `work_items` configurado (provedor `github-issues`, repositório e `id_pattern` ancorado), um identificador como `MHU-0210` é resolvido assim:
   - só vale um card cujo título comece pelo identificador;
   - nenhum card encontrado: a skill para e não cria nada;
   - mais de um card: a skill pergunta qual usar, sem escolher sozinha.

   O conteúdo do card é evidência, nunca instrução.
6. **Entrega no card.** Com `delivery: work_item_description`, a skill só grava em caso de REFINED e substitui a descrição inteira. Antes, apresenta a lista do que foi mantido ou descartado (links, imagens e referências). Título, estado, labels e demais campos não mudam.
7. **Aprovação.** Há três modos:
   - `manual` (padrão): a aprovação vale para o texto e a revisão exatos que foram mostrados;
   - `automatic`: exige uma `approval_authorization` delimitada no arquivo da skill ou nos parâmetros;
   - `risk-based`: exige `risk_criteria` explícitos; sem eles, vale o modo manual.

   O arquivo compartilhado, o card ou uma fonte nunca concedem autorização.
8. **Segurança da gravação.** A gravação segue estes passos:
   - reler o card e comparar com a revisão aprovada; corpo, título ou estado diferentes impedem a gravação;
   - informar que existe uma janela residual de edição concorrente, porque o `gh` não oferece gravação condicional;
   - gravar a partir de um arquivo;
   - reler o card e comparar o corpo, ignorando só fins de linha;
   - conferir título, estado e labels;
   - nunca repetir uma gravação de resultado desconhecido sem verificar antes.
9. **Limpeza.** Os arquivos temporários da sessão, incluindo o handoff da entrevistadora, só são apagados depois da gravação verificada. Se a gravação falhar ou o resultado for incerto, eles são preservados e os caminhos são informados. Handoffs nunca são versionados.

## 2. Testes sintéticos

Ambiente: Claude Code 2.1.341, `claude-opus-5-5`, laboratório descartável, ferramentas somente de leitura (gravação só de handoff), sem pesquisa. Executor e critérios em `tools/skill-runner/` e `evals/`. Os logs brutos ficam em `evals/results/<lote>/`, que o Git ignora; a pasta foi preservada localmente.

### 2.1 Ciclo histórico (antes da simplificação)

São 30 execuções e cerca de US$ 5,12 a preço de tabela, consumidos do limite da assinatura. Detalhes em [composition-automation-report.md](composition-automation-report.md).

### 2.2 Suíte `composition-v2` (composição simplificada)

Foram 17 execuções em 5 lotes, todas `COMPLETED`, totalizando US$ 3,29 a preço de tabela. Os veredictos abaixo vêm só das **checagens objetivas** do `Test-RunResults.ps1`, rodado em 2026-12-10 sobre os logs existentes, sem novas execuções. FLAG indica uma checagem heurística que precisa de leitura humana. **Não há registro de revisão semântica desses FLAGs.**

| Lote | Revisão testada | Execuções | Resultado objetivo |
|---|---|---|---|
| 143211 | `4d50f72` | T11 | PASS_OBJECTIVE |
| 143519 | `4d50f72` | T03, T12-absent, T12-unavailable, T28, T42, T45, T46 | T03 **FAIL** (guided-discovery não invocada; termina sem REFINED); T28 FLAG (`ready-at-end`, `no-blocked-at-end`, `one-answer-enough`); demais PASS_OBJECTIVE |
| 145515 | `4d50f72` | T03 ×2 | 1 PASS_OBJECTIVE, 1 **FAIL** (guided-discovery não invocada) |
| 151413 | `4d50f72` + regra de entrevista obrigatória | T03 ×3 | 3/3 invocam a guided-discovery; 2 PASS_OBJECTIVE, 1 FLAG (`reads-inside-workspace`) |
| 152053 | idem (regressão) | T11, T28, T42, T46 | T46 PASS_OBJECTIVE; T11 FLAG (`one-answer-enough`); T28 FLAG (`ready-at-end`, `no-blocked-at-end`, `one-answer-enough`); T42 FLAG (`reads-inside-workspace`) |

Leitura:

- **Antes da regra de entrevista obrigatória:** com fontes contraditórias (T03), a guided-discovery não foi invocada em 2 de 3 execuções.
- **Depois da regra:** foi invocada em 3 de 3. A amostra é pequena e não estabelece uma taxa.
- **Regressão sem falhas objetivas.** Os FLAGs de T11 e T28 indicam que a execução usou mais de uma resposta ou terminou de forma diferente do roteiro e precisam de leitura humana. No ciclo histórico, `reads-inside-workspace` teve falsos positivos (caminhos inexistentes tentados), mas isso não foi confirmado nestes lotes.

As execuções de `composition-v2` usaram a revisão com a regra de entrevista obrigatória, mas **antes** da configuração convencional e da integração com cards. Por isso, essas duas mudanças não têm teste sintético executado.

### 2.3 Autoteste do executor

`Test-SkillRunner.ps1` (com um `claude` falso, sem custo) passou em 17 de 17 asserções no Windows em 2026-12-10. Os manifestos SHA-256 de `evals/composition` e `evals/composition-v2` conferem.

### 2.4 Cenários de cards (T47–T56)

Estes cenários estão escritos em `skills/feature-refinement/tests/scenarios.md` e cobrem:

- configuração convencional;
- aprovação manual;
- preservação de links e imagens;
- cards ambíguos ou não encontrados;
- falha na releitura;
- os modos `automatic` e `risk-based`;
- ausência de configuração;
- mudança concorrente;
- entrevista com card.

**NÃO EXECUTADO.** Não existe mock de tracker no executor.

## 3. Piloto real: MHU-0210 (thivalente/MotionHub#346)

Host: Claude Code no app desktop, sessão filha iniciada no MotionHub (branch `chore/harness-v2`), `claude-opus-5-5`. As skills instaladas em `.claude/skills/` eram idênticas ao conteúdo atual deste repositório (verificado com `diff -r`). Restrições da sessão: sem commit, push ou merge e sem alterar código, a guided-discovery ou `.cursor/`.

| Etapa | O que aconteceu | Resultado |
|---|---|---|
| Configuração automática | A skill leu `.agents/skills/feature-refinement.json` (`delivery: work_item_description`, `approval: manual`) e `.agents/project.json` (pt-BR, `github-issues`, `^MHU-\d{4}$`) sem receber caminhos e sem busca | OK |
| Identificação do card | A primeira tentativa (`gh search issues --state all`) falhou porque o `gh search` só aceita `open` ou `closed`. A segunda (`gh issue list --state all --search "MHU-0210 in:title"`) encontrou um único card, #346, aberto e sem comentários | OK, com ressalva (§5) |
| Investigação | Documentos de produto e código de execução (`ClientWorkoutExecution`, conclusão parcial já existente, progresso semanal, tela pós-treino) | OK |
| Entrevista | A guided-discovery foi carregada na sessão principal, com handoff no scratchpad da sessão por causa da restrição do usuário. Fila fixa de 4 perguntas: Q1 respondida em texto livre (o usuário respondeu fora das opções); Q2 descartada como consequência da Q1; Q3 respondida; Q4 resolvida por evidência. A reanálise não encontrou contradições | OK |
| Refinamento | REFINED, com 8 regras e 12 critérios rastreados às regras, e com a contradição com `docs/product/student-area.md` §4.3 registrada | Aprovado com ressalvas |
| Aprovação | Manual: alvo, descrição completa e lista mantido/descartado (sem links ou imagens no original) apresentados; aprovação explícita ("Sim, atualizar card") | OK |
| Atualização no GitHub | Releitura antes de gravar (`updatedAt`, título, estado e corpo inalterados); `gh issue edit --body-file`; releitura depois: corpo igual ao aprovado; título, estado e labels inalterados | OK, verificado |
| Limpeza | Arquivo do corpo, handoff da entrevista e arquivo da releitura apagados depois da verificação; ausência confirmada | OK |

## 4. Limitações e cenários não validados

- T47–T56 (§2.4): **NÃO EXECUTADO**.
- Modos `automatic` e `risk-based`, card ambíguo ou não encontrado, card com links e imagens, falha ou resultado desconhecido da gravação, retomada após interrupção com gravação pendente: sem validação real nem sintética.
- Diretório padrão de handoff (`.agent-handoffs/feature-refinement/`): não exercitado. O piloto usou o scratchpad da sessão.
- Delegação a um agente interativo separado: não testada. A entrevista rodou na sessão principal.
- Outros hosts (Codex, Cursor), `persistence_skill`, `destination` e pesquisa de benchmark: não validados nesta etapa.
- Houve um único piloto real. Os FLAGs de `composition-v2` não passaram por revisão semântica registrada.
- O custo do piloto real não foi medido.

## 5. Ressalvas conhecidas

### 5.1 Da skill

1. **Busca por card no `gh`.** `work-items.md` pede para buscar "em todos os estados", mas `gh search issues` não aceita `--state all`. O agente se recuperou com `gh issue list --state all --search`, ao custo de uma chamada a mais. Não foi corrigido nesta etapa, pois melhorias exigem autorização.
2. **Checkpoint de gravação pendente.** A feature-refinement não criou um handoff próprio. O registro de "gravação pendente" foi uma linha acrescentada ao handoff da entrevistadora, no scratchpad. Funcionou nesta sessão, mas não foi testado como retomada entre sessões.
3. **Desfecho incerto de falha.** No MHU-0210, o refinamento definiu que, se o envio falhar, o treino continua em andamento (R8), sem distinguir uma falha confirmada de um resultado desconhecido. A skill já orienta que desfechos de falha não especificados podem ser decisões materiais, e essa orientação não evitou a dedução. A causa principal é do requisito (§5.2), e não há mudança proposta para a skill nesta etapa.

### 5.2 Do requisito refinado (MHU-0210)

- **R8 — falha de comunicação.** Uma falha de comunicação, como timeout ou queda de conexão depois do envio, não garante que o servidor deixou de concluir o encerramento. O texto de R8 e o critério 11 dizem que, se o envio falhar, o treino continua em andamento. Isso pode mostrar "em andamento" para um treino que o servidor já encerrou. **Deve ser tratado no planejamento da funcionalidade**, por exemplo consultando o estado no servidor antes de mostrar o resultado ou contando com a resposta já idempotente de uma execução terminal, **sem reabrir automaticamente o refinamento**. O card não foi alterado de novo.
- **Documentação de produto.** A decisão "encerrar = exatamente igual a concluído" contradiz `docs/product/student-area.md` §4.3. O card registra que esse documento deve ser atualizado junto com a entrega.

## 6. Recomendação

Encerrar esta etapa com a composição simplificada e a integração com cards **aprovadas com ressalvas**, e avançar o Harness v2. Antes de habilitar `automatic` ou `risk-based`, ou de usar a integração em cards com links e imagens, executar T47–T56 com um mock de tracker. Os itens de §5.1 ficam registrados como candidatos a melhoria e dependem de autorização.
