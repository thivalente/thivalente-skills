# Critérios de aceite, rastreabilidade e matriz de cobertura

Norma global (D-90). Vale para qualquer projeto; valores locais ficam na configuração do projeto.

## 1. Fonte de verdade

O corpo do card no provedor de work items é a fonte de verdade de requisitos, critérios de aceite e exemplos de comportamento. O processo não gera arquivos de cenários (por exemplo, `.feature`). Informação obrigatória ausente (card sem identificador verificável, critério sem ID) bloqueia o avanço; nunca desvia para outro procedimento.

## 2. Critério de aceite

Cada critério é uma afirmação observável com:

- **ID estável** `AC-<chave>-<seq>`: por padrão, `<chave>` é o identificador completo do work item codificado com percent-encoding UTF-8, sem perda. O projeto pode configurar uma extração explícita que preserve IDs existentes; nenhuma regra global extrai somente dígitos. `<seq>` tem no mínimo três dígitos, a partir de `001`. A identidade canônica inclui provedor, projeto/repositório e item, além do ID local; iguais entre projetos não colidem. Subtask referencia critério e origem do pai sem renumerar.
- **Criticidade:** `critical`, `normal` ou `optional`.
- **Exemplos de comportamento aprovados**, abaixo dos critérios aplicáveis, em texto natural: condição ou dado, ação e resultado observável. Cobrir fluxo principal e exceções, limites e regressões relevantes ao risco, sem quantidade fixa ou formato BDD obrigatório.

Antes de concluir o refinamento, apresentar os exemplos relevantes em bloco curto para aprovação, correção ou acréscimo humano. Resultado material indefinido retorna ao discovery; não inventar. Reutilizar aprovação explícita já registrada para o mesmo conteúdo e revisão; mudança material invalida somente o escopo afetado. Ausência de resposta ou autorização de escrita não aprova comportamento. Seguir a intervenção humana e publicação de EXECUTION; não liberar Ready sem aprovação válida.

O ID nunca é renumerado nem reaproveitado. Critério alterado mantém o ID; critério descartado fica marcado como `removido`, com o motivo; critério novo recebe o próximo número. O nível de teste não é definido no refinamento: vem do planejamento técnico.

Um critério removido é histórico, não evidência nem cobertura de uma obrigação atual. Se a decisão remover um comportamento e exigir seu contrário (por exemplo, não enviar uma notificação), essa regra negativa precisa de critério ativo. Respeitar a remoção explícita do ID antigo e criar o próximo ID livre para a obrigação nova; não mapear regra vigente apenas a uma linha removida.

## 3. Ciclo de vida

| Momento | Responsabilidade |
|---|---|
| Refinamento (skill global `feature-refinement`) | Cria os critérios, os IDs e a criticidade, no corpo do card |
| Aprovação visual | Incorpora ao card os critérios criados, alterados ou removidos por mudança aprovada na experiência |
| Decomposição | Distribui os critérios entre as subtasks; todo critério fica atribuído a ao menos uma, e cada subtask lista os IDs sob sua responsabilidade |
| Planejamento técnico | Consolida contratos, define o nível de teste de cada critério e abre a matriz de cobertura |
| Implementação e testes | Citam o ID no nome do teste ou em comentário e preenchem a matriz |
| Revisão | Confere critérios, matriz e evidências por ID |
| PR final | Resumo da matriz na descrição; a matriz de trabalho permanece no handoff |

## 4. Matriz de cobertura

Liga cada critério à evidência que o comprova. Colunas: **ID do critério**, **Critério**, **Criticidade**, **Cobertura** (o que a evidência comprova), **Tipo** (teste unitário/de aplicação, de interface, de ponta a ponta, `manual`, `accepted_gap`, `not_applicable`), **Evidência** (caminho e nome do teste, comando ou relatório), **Status**, **Justificativa**.

Status: `covered`, `accepted_gap`, `blocking_gap`, `execution_pending` (artefato criado e compilável, execução ainda pendente no executor autorizado; não é teste aprovado) e `not_applicable`.

Regras de bloqueio:

1. `blocking_gap` impede avançar até ser tratado.
2. Critério `critical` sem teste automatizado e sem exceção aprovada de forma explícita é `blocking_gap`.
3. `critical` sem teste automatizado, inclusive com verificação `manual`, permanece `blocking_gap` até aprovação humana explícita que identifique critério, revisão e lacuna aceita. Justificativa escrita pelo agente nunca concede essa exceção.
4. Critério `normal` sem cobertura exige justificativa. Critério `optional` pode ficar `accepted_gap` com justificativa mínima.
5. Exige-se evidência razoável por critério, não um teste por linha de exemplo. Comportamento melhor coberto em outra camada deve ficar explícito.
6. `covered` só com evidência de execução aprovada ou verificação humana concluída que prove de forma literal e direta a asserção central do critério na revisão atual. Teste criado ou compilável não equivale a executado ou aprovado. Não bastam teste que "passa perto", prova parcial, inferência arquitetural, prova adiada ou teste sem asserção explícita.
7. Interação de interface nova ou materialmente alterada exige teste de ponta a ponta diretamente relacionado ao critério, implementado e executado com sucesso antes de QA manual. Reutilize teste existente que cubra a ação e o resultado visível; testes de unidade e componentes não substituem essa execução. Sem impacto em interação, registre N/A fundamentado. Ausência, execução simulada ou evidência desatualizada bloqueiam a prontidão; exceção somente por decisão humana explícita conforme EXECUTION.
8. A evidência é proporcional ao comportamento e à revisão atual: interface em execução com captura ou trace e asserção pertinente, integração com fluxo real, backend/API/persistência com teste apropriado, scripts com execução e estado produzido. Uma demonstração visual com mocks não comprova integração. Registre origem, escopo, revisão e referência verificável; revisor avalia suficiência e pode reutilizar evidência válida.

A matriz não cria exigências de teste: a camada e o tipo vêm do planejamento técnico e do projeto. Validação que pertence a etapa posterior é registrada como cobertura futura sem bloquear a etapa atual, mas nunca como `covered`.

## 5. Fronteira global × projeto

Global: este documento e a skill `feature-refinement`. Projeto: onde ficam handoff e matriz, a sintaxe de citação do ID nos testes, os comandos de validação e os gates que consomem a matriz. Nenhuma regra aqui depende de linguagem, framework ou provedor específico.

## 6. Material anterior

Arquivos de cenários e citações de IDs anteriores ao processo permanecem apenas até a descontinuação do processo antigo; a remoção planejada está nas questões abertas de `DECISIONS.md`. Não são criados, editados nem usados como fonte neste processo.

## 7. Revisão e distribuição

Aplicar `EXECUTION.md`: snapshot/hash dos requisitos, classificação de mudança material, validade das evidências e instalação local identificada. Formatação não invalida aprovação automaticamente; alteração de ID estável não dispensa verificar a redação atual. Normas locais do projeto contêm somente valores e particularidades.
