# Execução e continuidade do Harness

Norma global. As configurações do projeto fornecem valores, caminhos, comandos, provedores e limites. Há um único fluxo; dado obrigatório ausente bloqueia a capacidade correspondente. O núcleo não pressupõe uma stack, um prefixo de card, uma ferramenta de IA ou uma máquina permanente.

## Autoridade e autorização

O card é autoridade de requisitos, prioridade e decisões humanas; Git é autoridade de código e branches; o provedor de PRs confirma integração. O registro operacional tem uma única máquina de estados: o checkpoint publicado permite continuar uma entrega; SQLite local, quando implementado, coordena a execução atual e materializa esse mesmo contrato. Handoff explica decisões e referencia evidências; não é outra máquina de estados.

Selecionar uma entrega para desenvolvimento autoriza planejamento, contratos, checklist, implementação, testes permitidos, correções dentro do limite, revisão e transições técnicas no escopo. Encerrar uma etapa não cria uma aprovação humana. O usuário intervém em lacunas materiais de produto, experiência visual, mudança material, exceção crítica, risco não resolvido, operação fora da permissão e aceite funcional integrado. Limite de tentativas esgotado bloqueia a unidade, preservando independentes. Não renovar orçamento só por mudar de sessão.

Autorização de ferramenta é distinta de aprovação técnica. Produção, acesso a segredos, operação destrutiva e execução em recurso compartilhado exigem a permissão e proteção correspondentes. Agente revisor não corrige a própria revisão; o executor corrige e reapresenta evidências afetadas.

## Fluxo do board e filas

Um projeto de cards, duas views Kanban filtradas pelo status, sem duplicar itens ou criar uma segunda máquina de estados. Os nomes abaixo são os do MotionHub; o núcleo usa conceitos e IDs mapeados por projeto.

| View | Colunas em ordem (somente estas) |
|---|---|
| Preparação | Backlog → To Analyze → Analysis → Analysis Review → Ready |
| Desenvolvimento | Todo → In Progress → Human Review → Awaiting Merge → Done |

| Status | Significado |
|---|---|
| Backlog | Demanda ainda não selecionada para preparação. |
| To Analyze | Selecionada pelo humano, aguardando capacidade de preparação; fila priorizada. |
| Analysis | Refinamento, frontend mockado quando aplicável, ajustes e decomposição em execução. |
| Analysis Review | Preparação aguardando resposta, decisão ou aprovação visual humana; não é execução ativa. |
| Ready | Preparação concluída, critérios e gates de prontidão satisfeitos; aguarda seleção humana para desenvolvimento. |
| Todo | Selecionada pelo humano para desenvolvimento; fila priorizada. |
| In Progress | Planejamento técnico, implementação, testes, correções e revisão técnica em execução. |
| Human Review | Desenvolvimento aguardando intervenção humana material, exceção, risco, limite esgotado ou aceite integrado. |
| Awaiting Merge | Unidade elegível aguardando integração manual/serializada conforme gates e permissões; não equivale a Done. |
| Done | Integração e validações exigidas concluídas, incluindo aceite integrado quando aplicável. |

Transições normais: humano seleciona Backlog → To Analyze e Ready → Todo. Harness assume To Analyze → Analysis e Todo → In Progress quando autorizado, elegível e com capacidade. Analysis ↔ Analysis Review e In Progress ↔ Human Review são transições condicionais geridas pelo Harness; antes de esperar, registrar pendência, fase/atividade de retorno e evidências no checkpoint ou registro autoritativo do card quando ainda não há branch. Resposta suficiente retoma a atividade da mesma fase automaticamente (ou no próximo acionamento se desligado); feedback que pede ajustes também retoma a fase, sem marcar aprovação. Aprovação visual não é necessária para cards sem impacto visual. Analysis → Ready somente após todos os requisitos de prontidão, inclusive decomposição quando necessária. In Progress → Awaiting Merge somente com os gates/revisões pertinentes satisfeitos; Awaiting Merge → Done somente após integração e validações exigidas. Se a integração exigir correção, retomar In Progress; se exigir decisão humana, Human Review, preservando o checkpoint e reavaliando elegibilidade antes de retornar à fila. Aceite integrado posterior à integração, quando aplicável, pode exigir Human Review antes de Done, sem repetir merge confirmado. Casos excepcionais de recuperação/reaprovação seguem as normas existentes e conservam a fase de origem.

O humano ordena manualmente To Analyze e Todo de forma independente. O Harness escolhe o primeiro item elegível na ordem de cada fila, respeitando capacidade, dependências e recursos compartilhados; itens bloqueados não impedem independentes. Não escolher arbitrariamente do Backlog nem de Ready. A leitura confiável da ordem manual via API deve ser comprovada antes da seleção automática; não inferir prioridade da ordem retornada sem prova. Até existir seleção automática validada, /develop <CARD> é acionamento explícito humano, que autoriza preparar um card nomeado (inclusive seleção explícita a partir do Backlog, registrando To Analyze antes de Analysis) ou retomar trabalho existente; Ready ainda exige seleção humana para Todo antes de desenvolvimento. A entrada não deve saltar a preparação por encontrar Todo sem evidências válidas. Não mover cards legados automaticamente para regularizar o board.

Analysis Review preserva phase=analysis; Human Review preserva phase=development; To Analyze/Todo são filas, não novas fases técnicas. A configuração deve mapear os dez status, preservando IDs existentes. A adoção exige atualizar consumidores, validar transições e retomada por fase, comprovar prioridade das filas e distribuir pacote verificado; enquanto isso não estiver demonstrado, não alegar suporte operacional aos novos status ou habilitar seleção automática.

Fase recuperada não autoriza transição incompatível com o status atual nem substitui a seleção Ready → Todo. In Progress permite retomar desenvolvimento comprovado, não iniciar um checkpoint Ready. Antes de mover para revisão humana, a persistência/publicação existente deve terminar e a entrada deve recuperar e conferir a pendência na fonte autoritativa; arquivo apenas local ou publicação falha/incerta não libera a coluna. `BLOCKED` sem pendência estruturada chama o owner de refinamento para identificar e registrar a dúvida antes da espera. Correção técnica em Awaiting Merge retorna à etapa vigente somente com seu checkpoint `status=blocked` e evidências não vazias, sem reaproveitar prova de outra etapa; sem essa prova, reconciliar a publicação. Aceite pós-merge e conclusão administrativa do agregado preservam integrações confirmadas.

O campo opcional `human_intervention` pertence ao checkpoint único: `status` (`pending` ou `resolved`), `phase`, `reason`, `decision_pending`, `return_activity` e `evidence` (referências não vazias). Uma resolução acrescenta `resolution={outcome,decision,evidence}`, com `outcome=resume|changes_requested|approved` e a mesma identidade de decisão humana usada nas aprovações. A resolução deve conservar o conteúdo e o escopo da resposta; texto suficiente é avaliado pelo owner, nunca por uma palavra-chave ou pela coluna do board. Ajustes não aprovam a experiência. Pendência não resolvida impede executar o owner. Ao resolver, conservar a etapa técnica vigente, atualizar os campos afetados (inclusive `visual` quando pertinente), publicar e retomar sem exigir movimentação humana. O histórico resolvido pode permanecer no mesmo checkpoint; não redireciona etapas posteriores.

Antes de existir branch, o mesmo registro `harness:checkpoint` do card contém `state` com branch/base nulas, fase Analysis, etapa project e a pendência. Quando o trabalho passar ao Git, publicar o checkpoint na branch e substituir o registro por seu índice de localização; não manter duas cópias autoritativas. Aprovações, etapas concluídas e requisitos continuam sujeitos às validações existentes. Mudança de requisitos encaminha ao owner project para análise de impacto registrada no mesmo checkpoint: revisão anterior/atual, atividades afetadas, evidências e decisão sobre reaprovação. Atualizar a revisão somente após essa análise; conservar resultados independentes e não reiniciar a especificação automaticamente.

## Unidade integrável e Git

A menor entrega que possa integrar com segurança é a unidade de execução. Card simples conserva uma branch, inclusive após aprovação visual em Analysis. Card decomposto usa branch e PR por subtask independentemente integrável. Dependências de implementação, integração e contenção de recurso são distintas. Não dividir automaticamente por camada nem fixar tamanho arbitrário de diff.

Branch intermediária só é usada com justificativa de que as partes não podem integrar separadamente. Ela representa uma unidade integrável, não a conveniência do coordenador. Subtasks integradas na intermediária não são apresentadas como entregues na base; a integração definitiva e seus gates continuam necessários. A fila serializa integração, preservando implementação independente paralela. Merge permanece manual até demonstração das garantias contra alteração concorrente da combinação validada.

Uma entrega intermediária não quebra comportamento existente, contratos ou execução dependente de código ausente, nem expõe funcionalidade incompleta. Feature flag somente quando necessária. Sem isolamento funcional seguro, não integrar. Subtask Done exige integração efetiva na base e validações exigidas; pai Done exige todas as entregas e aceite integrado. PR individual não fecha automaticamente o pai.

### Aproveitar frontend aprovado na decomposição

Preservar a branch de Analysis e o commit aprovado como referência imutável. Durante a decomposição, mapear cada alteração aprovada e cada critério para sua unidade proprietária. Manter um inventário compacto de origem, commits/arquivos ou trechos, destino, dependências e decisão de integração. Alteração compartilhada tem um único proprietário e integra antes dos consumidores.

Quando o código aprovado já corresponde a uma unidade segura, reutilizar sua branch. Para unidades independentes, criar branch da base atualizada e aplicar somente os commits coerentes daquela unidade; se o commit aprovado misturar unidades, extrair um patch delimitado do diff da base aprovada até o commit aprovado, revisar seu conteúdo e registrar origem e destino. Não mergear nem cherry-pickar o frontend inteiro em cada subtask. Não reescrever o commit aprovado nem reconstruir a tela. Mudanças já integradas são consumidas pela base, nunca reaplicadas.

Cada extração verifica escopo, dependências, ausência de partes indevidas e equivalência da experiência que assume. Quando o recorte não for seguro, reorganizar a unidade ou justificar a intermediária; não alterar a estratégia incremental só para facilitar transporte de código. A equivalência final é verificada no conjunto integrado, mantendo reaprovação somente para mudança material de experiência. Mocks continuam na borda oficial e fora do bundle real conforme os gates do projeto.

## Instalação e bootstrap

As normas oficiais vivem neste repositório. A distribuição junto às skills é gerada a partir de um commit explícito, com manifesto de hashes; não é uma segunda fonte editável. Um único diretório local canônico é configurado para todos os hosts. Copiar arquivos continua sendo o mecanismo de instalação; a ferramenta de cópia controla revisão, integridade e atualização deliberada, sem baixar outra norma na execução.

Antes de escolher etapa, verificar presença e integridade do pacote instalado e revisão requerida pelo projeto. Registrar revisão das normas e identificação das skills utilizadas. Cópias antigas de skill não são selecionadas pelo nome quando o projeto indica um caminho canônico explícito. Divergência de revisão, norma ausente ou skill diferente bloqueia; não consultar branch padrão ou outra instalação silenciosamente. A atualização não substitui arquivos locais divergentes sem preservação e conferência explícitas.

Bootstrap local não significa execução offline: acesso a GitHub e ao provedor de IA pode exigir rede. O pacote de revisão pode ser instalado antes do merge, desde que o commit esteja identificado. Formato de contrato pode ter um identificador técnico de schema; isso não cria versões ou nomes concorrentes do processo.

## Identidade e requisitos

Identidade canônica da unidade: provedor, projeto/repositório e identificador exato do item, mais unidade quando necessária. Não comparar apenas dígitos ou nomes de branch. O ID local do critério é `AC-<chave>-<sequência>`; a chave é o identificador completo codificado sem perda, salvo extração explicitamente configurada pelo projeto. Sua referência canônica inclui projeto e work item, impedindo colisões entre projetos. IDs existentes não são migrados por estética. Subtask referencia os IDs e a origem do pai; não renumera nem cria cópias dos critérios comuns.

O handoff conserva a revisão original dos requisitos e uma representação de trabalho. Uma normalização mecânica de fins de linha, espaços de apresentação e numeração não comprova equivalência semântica. Guardar hash do texto normalizado e snapshot dos critérios/decisões relevantes. Diferença apenas de apresentação pode ser classificada e registrada sem nova aprovação; mudança textual substantiva exige julgamento do impacto, não aprovação automática nem invalidação automática.

A aprovação visual registra item/projeto, identidade da decisão humana, data, commit/base, revisão dos requisitos, snapshot pertinente, escopo e gates. Sempre que `visual.status=approved`, inclusive em development/done, são obrigatórios: `decision={kind:human,by,at,reference}`, `commit`, `base`, `requirements={revision,snapshot}`, `scope` não vazio e `gates=[{name,result:passed,evidence:[{path,hash}]}]`. Commits são SHAs completos, revisão/hash são SHA-256 e `at` é data/hora identificável. A entrada confere ancestralidade, snapshot e hashes dos artefatos no commit publicado do checkpoint, além da existência da referência da decisão no card. Essas checagens mecânicas não interpretam a vontade humana: o registro deve conservar o conteúdo explícito da aprovação, atribuído ao usuário, e seu escopo. Critério mantém seu ID quando o texto muda, mas a evidência deve corresponder à sua revisão atual. Conferir a autoridade remota na entrada, retomada, antes de publicar e quando houver sinal de mudança; não reler a cada comando nem confiar indefinidamente numa cópia local.

## Checkpoint único

O checkpoint indicado pelo projeto (arquivo para entrega com código; registro do card para pai agregado, sem cópia concorrente) guarda `role` quando agregado, `work_item`, `unit`, `phase`, `current_stage`, `completed`, `checkpoints`, `visual`, `branch`, `base`, `requirements`, `norm_revision` e `decomposition` (`done` ou `not_applicable` quando a decomposição já ocorreu). Branch/base podem ser nulas antes da atividade que exige código. `completed` contém somente etapas com checkpoint concluído e evidências verificáveis. `checkpoints` referencia gate, resultado e revisão; presença de Markdown não comprova conclusão. Ready exige `decomposition` registrada. A entrada recupera esse campo do mesmo checkpoint; não há outra fonte.

Fases: `analysis`, `ready`, `development`, `done`. As etapas do projeto conservam seus identificadores. Na fase visual `analysis`, a atividade é frontend, mas especificação e frontend definitivo não estão concluídos. Ao aprovar, retomar Analysis para concluir as atividades de prontidão; somente quando todas concluídas, `phase=ready`, próxima atividade é planejamento/especificação, e `frontend` não entra em `completed`. Ao selecionar o card, `phase=development`; consolidar contratos e executar gates adiados antes de backend. Card sem impacto visual usa o mesmo contrato, com visual não aplicável e justificativa; em Analysis/Ready ainda sem branch, a próxima atividade é preparação (`project`), sem pular contratos ou etapas técnicas.

### Aceite do pai com entregas independentes

O mesmo checkpoint tem `role=aggregate` para o pai que não precisa de outra implementação/PR. Após confirmar a lista completa de unidades do planejamento vigente, seus PRs integrados na base e gates/pós-merge, preparar o estado com `prepareIntegratedAcceptance` (CLI `aggregate pai.json integracoes.json`). Preservar checkpoints anteriores como histórico, sem marcar branch/spec/frontend/backend como se executados pelo pai. A sequência aplicável é project -> final_checkpoints -> manual -> publish. Os mesmos owners finais e de QA realizam revisão do conjunto e aceite integrado; não existe outro workflow.

`aggregate` contém `base_ref`, `commit` integrado, `requirements_revision`, `expected_units`, `deliveries` e `evidence` da decomposição/reconciliação. Cada entrega identifica work_item (provider/repository/id/unit), PR, merge_commit, evidência e `post_merge={result:passed,commit,evidence}` sobre a revisão integrada. A lista esperada vem do card/plano vigente, nunca da conveniência de considerar somente o que terminou. Ausente/extra/duplicada ou requisitos divergentes bloqueiam. A entrada consulta PR/base/ancestralidade; referências e evidência dos gates são conferidas pelo owner antes do aceite.

O checkpoint agregado é publicado como `state` no registro estruturado do próprio card: ele é a única cópia autoritativa desse checkpoint, sem `_state.json` concorrente no Git, nova branch de evidências ou PR sem código. O registro conserva identidade/unidade e `visual_checkpoint_commit` quando é necessário verificar os artefatos da aprovação visual anterior. Alterações de código necessárias voltam à unidade responsável; não são escondidas no fechamento do pai. Mudança da base integrada exige reconciliação de impacto, não reinício de desenvolvimento. A conclusão de manual exige `aggregate.acceptance={decision,commit,requirements_revision}` com decisão humana e revisão coincidentes. Publish do agregado confirma integrações, aceite e registro no card, depois marca done; não cria commit/PR de produto. Falha/recusa conserva manual e suas iterações.

### Entrada e recuperação

1. Resolver univocamente card e unidade; carregar configuração e pacote normativo verificado. No chat, a entrada única de preparação e retomada é `/develop <CARD>` (skill `develop` do pacote); ela não substitui os owners das etapas. O mesmo comando encadeia refinamento, preparação, prototipação mockada, decomposição e Ready; para só nas paradas humanas (lacuna material, aprovação visual, seleção para Todo). Caminhos de bootstrap/entrada/checkpoint e nomes dos owners vêm da configuração do projeto.
2. Buscar branches remotas e registros estruturados do card; validar correspondência de item/unidade, branch e commit. Branch de subtask não é ambiguidade de branch do pai: o registro identifica seu papel.
3. Recuperar a mesma branch publicada e seu checkpoint/handoff/evidências. Após limpeza de publicação, usar somente o `evidence_commit` completo previamente registrado no card, conferir ancestralidade à branch e carregar o checkpoint daquele commit. Checkpoint histórico de publicação retoma como reconciliação: consultar PR/status/commit atuais antes de repetir commit/push/criação/movimento. Checkpoint presente porém inválido não permite desviar para uma cópia antiga. Worktree não é durável. Não criar nova branch antes dessa descoberta.
4. Validar campos, ordem, fase, checkpoints e referências ao código; reconciliar efeitos externos e processos ativos. Estado ausente não autoriza inferir etapa pelo nome de arquivo. Recuperar somente por registro explícito consistente; ambiguidade material bloqueia, sem apagar ou reiniciar trabalho.
5. Comparar requisitos, base, permissões e evidências; invalidar somente o que mudou. Atualizar branch publicada por merge, preservando o commit aprovado.
6. Continuar a última atividade não concluída. Aprovação humana já válida não é pedida novamente. Resultado incerto de escrita exige consulta antes de repetição.

Uma cópia de trabalho é descartável; publicá-la em checkpoints e ao encerrar sessão. Antes de trocar de máquina, suspender a execução anterior e confirmar processos/reservas. SQLite local não oferece lock entre máquinas. Execução distribuída simultânea permanece evolução futura, com coordenação compartilhada a projetar e validar.

## Evidências

Separar cache local de retratos/diffs, recibos compactos duráveis no handoff da branch e logs extensos locais. Recibo é produzido pelo executor do comando, identifica unidade, gate, comando literal, resultado, início/fim, entradas/hashes, versões de ferramentas/configuração, base e código de referência. Registrar explicitamente `normative={source_revision,bundle_digest}` do pacote verificado no início da execução; ausência/divergência impede reutilização automática. Atualização exige análise proporcional e nova execução dos gates afetados; não alterar recibo anterior para fingir outra proveniência. Recibo sem execução não existe; hash sozinho não comprova sucesso. Segredos e logs extensos não entram em Git.

Validar por conteúdo relevante, não por igualdade artificial de HEAD. O commit que adiciona o recibo não pode fazer parte de suas próprias entradas. O checkpoint referencia o recibo; a combinação publicada deve conservar os hashes validados. Alterações em código, scripts de gate, dependências, configuração ou comando pertinentes invalidam. Recuperação significa conseguir ler o registro histórico, mesmo em outro sistema operacional; reutilização exige ambiente compatível. A implementação imediata conserva comparação exata de plataforma, ferramentas, pacote e entradas: mudança de sistema recupera o recibo, mas sinaliza `environment_changed` e exige executar o gate pertinente. Isso não invalida a existência histórica do resultado nem exige repetir etapas independentes. Compatibilidade mais fina por gate só poderá flexibilizar essa restrição depois de prova específica. Outro runtime/máquina revalida versões e contexto de execução; incompatibilidade pede execução do gate afetado, não reconstrução da entrega.

Depois de integradas as entregas, preservar um resumo durável com referências às evidências na história da branch/PR e commits. Antes de remover handoff da árvore de produto, confirmar publicação da evidência e guardar no card, antes da limpeza e mesmo antes de existir PR, o `evidence_commit` completo e o caminho do checkpoint; reler esse índice e confirmar que o commit é recuperável. PR subsequente referencia a mesma prova. A limpeza pode alterar apenas artefatos de trabalho excluídos das entradas do produto. Confirmar novamente o escopo final; não apagar o único exemplar antes da persistência remota. Não criar branch separada de evidências.

## Qualidade e testes

Estados distintos: criado, compilável, executado, aprovado e pendente. `covered` exige evidência direta e suficiente de execução aprovada ou verificação humana realmente concluída, conforme a norma de aceite; teste escrito/compilável não é aprovado. Critério crítico sem teste automatizado é `blocking_gap` até exceção humana explícita que identifique critério, revisão e lacuna. Justificativa do agente não concede exceção.

Executar testes autorizados por impacto e ampliar quando necessário. Suíte completa periódica complementa validação direcionada, com recuperação de regressões. Um executor determinístico deve permitir comando longo sem LLM aguardando, registrar resultado e retomar após término; sua implementação completa é pré-requisito do piloto de autonomia, não do experimento somente visual. Não apresentar esse executor como implementado até teste real. Builds, validadores e suítes existentes são preservados.

Revisão técnica independente por unidade, proporcional ao risco. Revisor avalia critérios, contratos, código, reutilização, testes e evidências; executor corrige, reexecuta gates afetados e revisor confere correções. Não repetir revisão completa válida por formalidade. A composição entre entregas exige revisão dos impactos conjuntos. O humano valida a funcionalidade integrada do pai, não faz code review nem aceite de cada subtask.

## Publicação e segurança

Publicar somente caminhos e alterações do escopo autorizado, revisado e validado. Registrar um manifesto de escopo antes do staging e conferir diff staged e entradas após os hooks. Alterações preexistentes e inesperadas não são incorporadas, descartadas ou movidas automaticamente. Se não puder separá-las com segurança, bloquear essa publicação e preservar arquivos. Não usar `git add .` por padrão.

Criar PR quando a unidade estiver pronta; em Analysis publicar branch sem PR. Não fechar pai por palavra-chave de PR individual. Validar combinação origem/base, alterações concorrentes e testes afetados antes de integração; confirmar resultado e smoke tests depois. Sem garantia suficiente, merge humano sem bypass administrativo. Regressão bloqueante suspende novas integrações na branch afetada; correção/reversão segura tem limite e preserva independentes, sem reversão em cascata.

Worktree não é sandbox. Antes de concorrência, demonstrar escrita restrita, controle de rede/segredos, claims de execução, portas/bancos/volumes/processos exclusivos e recuperação. Reserva expirada não permite matar um processo sem verificar sua identidade e proprietário. Não construir sandbox ou infraestrutura distribuída por antecipação.

## Medição e limites de implementação

Registrar tempo de parede, atenção humana, espera, tentativas, chamadas úteis, tokens/custos disponíveis, reexecuções, retrabalho, conflitos, regressões, tamanho/independência, reaproveitamento visual e sobreposição real. Desconhecido permanece desconhecido; consumo de cache não é quota da assinatura. Não impor metas sem baseline nem repetir artificialmente o processo anterior.

O coordenador futuro mantém elegibilidade, recursos, SQLite, checkpoints, operações pendentes/confirmadas, reconciliação, logs e status. Antes de implementá-lo, comparar Symphony e interfaces nativas por responsabilidade. Testar uma entrega e sua recuperação antes de duas execuções independentes. Gatilhos de board, outros trackers, roteamento e execução distribuída dependem de benefício demonstrado; não são capacidades atuais.

## Escopo acumulado de publicação

O manifesto autorizado contém `files` (index atual, inclusive vazio) e `delivery={base_ref,base_commit,head_commit,files}` (entrega acumulada). Resolver/fetch a base de integração configurada e fixar seus SHAs antes da revisão. Comparar caminhos e hashes do index inteiro contra o ancestral comum de base/HEAD; isso inclui alterações de commits anteriores, deleções e renomes como remoção/acréscimo. Base/HEAD divergentes do manifesto bloqueiam. O conjunto acumulado é aprovado/revisado pelo escopo da tarefa e suas evidências; não gerar autorização automaticamente a partir de tudo que estiver na branch.

O verificador devolve a árvore Git validada. Após hooks/commit, a árvore do commit deve ser idêntica, antes do push/PR; divergência exige revisão e verificações afetadas. Conferir também a base/head efetivos do PR antes da publicação. Este controle verifica conteúdo final da entrega; não é scanner de segredos nem auditoria de cada blob histórico apagado. Os controles usuais de segredos continuam obrigatórios. Merge continua manual.
