# Aprovação visual no frontend mockado (Analysis)

**Estado:** norma consolidada em 12/12/2026 após revisão independente (D-87 a D-93); implementação e validação das capacidades em `PROGRESS.md`; piloto não iniciado. Substitui `DESIGN-SYSTEM-SYNC.md` como fluxo padrão de aprovação visual; aquele documento fica preservado como histórico dos experimentos Penpot/Figma e não é mais exigido (D-84).

Princípio: o frontend real, com dados simulados e o Design System em código, é o artefato de aprovação **e** a base da implementação. O usuário aprova a experiência; não revisa código, contratos nem arquitetura. A IA responde pela qualidade técnica com os gates que o projeto já possui. Nada aqui cria um segundo frontend, um protótipo descartável, um catálogo paralelo ou um processo de sincronização.

## 1. Fronteira global × projeto

| Harness global (este documento) | Projeto (configuração versionada no repositório do projeto) |
|---|---|
| Quando exigir aprovação visual; quando criar a branch | Branch de integração, prefixo e padrão de nome de branch |
| Como preservar o frontend aprovado e como retomá-lo | Comando e rota para executar o frontend mockado |
| Como tratar contratos provisórios | Estratégia de mocks, referências de contratos e padrões de API |
| Gates: preservar os do projeto; regras para adaptá-los | Quais gates existem, comandos e qual deles é adiado e para onde |
| Registro no card (marcador) e descoberta determinística | Provedor do card e identificador |
| Reaprovação, decomposição, integração e revalidação | Design System em código, padrões de UI, i18n, acessibilidade |
| Autorização de servidor local, navegador e Playwright para o agente na fase visual | Regras locais que limitam essas ferramentas |

Normas globais referenciam configurações do projeto **pelo nome do conceito** (ex.: "comando de execução do frontend mockado"), nunca por caminho ou tecnologia de um projeto específico. Nenhuma regra desta norma pressupõe Angular.

## 2. Quando se aplica

Aplica-se a card que cria ou altera experiência visível: tela nova, mudança de layout, fluxo, navegação, estados, interação, responsividade ou mudança visual em componente compartilhado.

Não se aplica (registrar `N/A` com justificativa no refinamento): card sem interface; correção que restaura comportamento visual já aprovado sem alterá-lo; ajuste textual sem impacto de layout; backend, infraestrutura ou alteração interna. Dúvida material sobre impacto de UX: aplica-se.

Card sem impacto visual não exige frontend mockado, aprovação visual nem branch em Analysis. A branch é criada ao entrar em desenvolvimento (seção 8).

## 3. Fluxo em Analysis (card com impacto visual)

1. Executar o refinamento e consolidar requisitos, critérios de aceite com ID estável `AC-<chave>-<seq>` e exemplos de comportamento no corpo do card (`ACCEPTANCE-CRITERIA.md`). A skill `develop` encadeia este passo, a preparação e o frontend mockado a partir de `/develop <CARD>`, sem comando intermediário.
2. Identificar o impacto visual.
3. Criar a branch do card a partir da branch de integração atualizada, em worktree quando aplicável (seção 7).
4. Desenvolver o frontend mockado conforme a seção 4, aplicando o processo de frontend com mocks que o projeto já possui.
5. Executar os gates do projeto aplicáveis (seção 6).
6. Apresentar a funcionalidade: o usuário acessa o frontend mockado e navega. A espera e a retomada seguem Analysis Review conforme a seção Fluxo do board e filas de EXECUTION.md.
7. Ajustar conforme o feedback e reexecutar as validações afetadas, até a aprovação. Não há limite artificial de rodadas. Mudança de comportamento aprovada nesta iteração é incorporada ao corpo do card (critério criado, alterado ou removido, sem renumerar IDs).
8. Registrar a aprovação: publicar a branch e registrar o marcador no card (seção 7).
9. Concluir a decomposição, quando necessária, distribuindo os critérios `AC-…` entre as subtasks (todo critério atribuído a ao menos uma), e avançar a Ready pelos critérios existentes. Depois da aprovação visual registrada, `/develop` continua automaticamente nesta etapa e na movimentação para Ready, sem novo comando. Ready não autoriza implementação; a seleção humana para Todo permanece.

A aprovação visual ocorre antes de concluir a decomposição e de entrar em Ready. O código produzido **não** é integrado à branch de integração e **não** abre PR em Analysis.

## 4. Escopo do frontend mockado

Reaproveita o processo de frontend com mocks do projeto, com as interações necessárias para avaliar a experiência, quando aplicáveis: navegação, formulários, filtros, listagens, diálogos, estados visuais, validações apresentadas ao usuário, responsividade e comportamentos simulados. Não é uma representação estática. O objetivo é um frontend reaproveitável, próximo do definitivo, sem implementar o backend.

Componentes, tokens, estilos e padrões do Design System em código são reutilizados; componentes ou alterações compartilhadas são criados no código somente quando necessário e avaliados visualmente na própria aprovação.

## 5. Contratos provisórios

A ausência de planejamento técnico definitivo não autoriza mocks ou contratos improvisados.

- **Tela ou funcionalidade existente:** reutilizar contratos, serviços, DTOs e handlers existentes; estender somente quando necessário, preservando os padrões da funcionalidade.
- **Tela ou funcionalidade nova:** propor os contratos necessários e criar endpoints simulados, DTOs e demais estruturas pelos mecanismos e padrões de nomenclatura do projeto.
- Os contratos criados ou alterados em Analysis são **provisórios**, com qualidade suficiente para serem reaproveitados. Não exigem revisão humana em Analysis.
- No planejamento técnico em In Progress: revisar e consolidar os contratos, validar compatibilidade com a arquitetura e o backend, e adequar o frontend quando houver mudança.
- O projeto mantém uma referência objetiva dos padrões de API (nomenclatura, contratos, DTOs, paginação e filtros, erros, permissões, serviços do frontend, organização dos mocks, extensão de contratos). Reutilizar o que existe; complementar somente lacunas reais.

## 5a. Requisitos e critérios de aceite

Requisitos, critérios e exemplos de comportamento vivem no corpo do card, com IDs `AC-<chave>-<seq>`, conforme `ACCEPTANCE-CRITERIA.md` (D-85). Nesta norma: a aprovação visual incorpora ao card as mudanças de comportamento aprovadas, e a decomposição distribui os critérios entre as subtasks.

## 6. Gates e responsabilidades

Os gates do processo de frontend com mocks do projeto aplicam-se **integralmente** ao frontend mockado. Não substituir validadores por verificações superficiais nem criar gates paralelos.

Só é admissível adaptar um gate porque, em Analysis: o contrato ainda é provisório, o backend não existe ou o planejamento técnico definitivo não ocorreu. Cada adaptação registra: a validação original, por que não pode ocorrer em Analysis, em qual etapa ocorrerá e como preserva a finalidade. O projeto publica essa relação em sua configuração. Nenhuma validação necessária à entrega final se perde. Gate que depende de contrato aprovado ou de documentação de comportamento ainda inexistente (ex.: matriz de cobertura de critérios) é **diferido** para In Progress, onde é obrigatório; nunca registrado como cumprido em Analysis.

| Responsabilidade | Humano | IA |
|---|---|---|
| UI, UX, navegabilidade, interações, comportamento percebido | Aprova | Implementa e ajusta |
| Código, contratos, arquitetura, gates | Não revisa | Responde, com os padrões e gates do projeto |
| Revisão técnica independente completa | Não exige segundo code review humano | Mantida ao final do desenvolvimento (D-45, D-46) |
| Validação funcional da entrega integrada | Quando aplicável (D-57) | Prepara evidências |

A aprovação visual não representa aprovação técnica nem conclusão da funcionalidade. Card não é Done por ter interface aprovada.

O agente pode usar servidor local, navegador e automação de teste de interface para verificar o que implementou durante a fase visual, respeitando as demais restrições do projeto (porta própria por worktree, encerramento dos processos que iniciou, sem ocupar recursos compartilhados).

## 7. Branch, registro e continuidade

Aplicar o contrato único de `EXECUTION.md` para identidade, checkpoint, descoberta e evidências. Branch de card simples é a mesma em Analysis e desenvolvimento. Publicar branch e handoff compacto em checkpoints e ao encerrar sessão, sem PR em Analysis. Worktree e servidor são descartáveis.

O marcador `harness:visual-approved` identifica projeto/item/unidade, papel da branch, commit/base aprovados, revisão e snapshot dos requisitos/critérios, referência da decisão humana, data, comando/rota, escopo e evidências. O checkpoint usa os campos obrigatórios e a conferência de referências definidos em EXECUTION (`decision`, commit/base, requirements, scope e gates), inclusive após mudar de fase. Campo approved isolado nunca é suficiente. O checkpoint publicado registra fase visual aprovada e gates diferidos; não marca frontend definitivo concluído.

Na entrada, buscar branch e registros do card antes de criar trabalho. Validar item, papel da branch, commit existente e ancestralidade, requisitos e checkpoints. Sem marcador, uma branch pode representar trabalho interrompido; nunca inferir aprovação ou conclusão por arquivo. Múltiplas branches de subtasks não são ambiguidade da branch visual. Referência ausente/inconsistente exige reconciliação sem apagar, reconstruir ou pular etapas automaticamente.

## 8. Desenvolvimento e reaprovação

Recuperar a branch publicada correspondente à unidade, atualizar base por merge, preservar commit aprovado e revalidar premissas. Planejamento técnico consolida contratos provisórios e define testes/matriz; concluir os gates adiados antes de backend. A fase A não substitui nenhuma obrigação da fase de fechamento.

Nova aprovação humana somente se houver mudança material de experiência, requisito ou comportamento. Mudança de apresentação no texto, refatoração, contrato compatível ou atualização de branch não bastam para invalidar aprovação. Diferença de hash aciona análise de impacto com snapshot dos requisitos; julgamento semântico não é substituído por normalização textual. Registrar a análise e reexecutar frontend quando necessário para decidir.

## 9. Gates e aprovações técnicas

Aprovação humana é da experiência. Contrato, matriz, checklist, planejamento, caso de uso, correção e fechamento técnico seguem automaticamente dentro do escopo autorizado, com gates e revisão independente. Matriz/testes diferidos na fase visual nunca são declarados aprovados. Critério crítico sem automação exige exceção humana explícita conforme `ACCEPTANCE-CRITERIA.md`.

## 10. Decomposição e integração

A menor entrega segura é a unidade integrável. Subtask independente usa branch/PR próprios e integra na base pela fila serializada após gates/revisão. Intermediária só se partes não puderem integrar separadamente, com justificativa. O humano valida o pai integrado, sem code review ou aprovação individual de subtask.

A branch visual conserva o commit aprovado. Mapear alterações e critérios para um único proprietário por unidade, inclusive componentes compartilhados. Reutilizar a branch quando corresponder à entrega; caso contrário extrair commits/patches delimitados conforme `EXECUTION.md`. Mudança compartilhada integra antes dos consumidores. Não replicar todo o frontend, reescrever aprovação ou usar a branch visual como PR gigante por conveniência.

Cada extração é revisada e valida somente o que pode integrar com segurança. Parte incompleta não é exposta; mocks continuam isolados e fora do bundle real. Ao integrar unidades, revalidar interações e experiência final; reaprovar somente se materialmente alterada. Subtask Done exige integração na base e gates; pai Done exige todas as entregas e aceite integrado, nunca fechamento por PR individual.

## 11. Design System

A fonte de verdade é o código da aplicação. Não há biblioteca, catálogo de telas ou inventário em ferramenta externa. A documentação e as regras de adoção do DS pertencem ao projeto.

## 12. Ready e Done

- **Ready (card com impacto visual):** requisitos e critérios de aceite `AC-…` consolidados no card; frontend mockado aprovado, com marcador registrado; gates de Analysis concluídos; decomposição quando necessária, dependências e conflitos identificados.
- **Done:** implementação completa, gates restantes, revisão independente, validação funcional integrada quando aplicável (D-57), integração e validações pós-merge exigidas.

## 13. O que esta norma não garante

Não valida o piloto. Estão por demonstrar: custo e tempo reais do frontend mockado em Analysis, adequação das adaptações de gates, integração incremental de subtasks com revalidação, deriva visual numa branch publicada por semanas e a autorização de ferramentas locais. Ferramenta externa de design não faz parte do fluxo padrão; adotá-la num projeto futuro seria decisão específica desse projeto, sem requisito no fluxo global.
