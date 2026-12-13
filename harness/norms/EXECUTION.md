# Execução e continuidade do Harness

Norma global. As configurações do projeto fornecem valores, caminhos, comandos, provedores e limites. Há um único fluxo; dado obrigatório ausente bloqueia a capacidade correspondente. O núcleo não pressupõe uma stack, um prefixo de card, uma ferramenta de IA ou uma máquina permanente.

## Autoridade e autorização

O card é autoridade de requisitos, prioridade e decisões humanas; Git é autoridade de código e branches; o provedor de PRs confirma integração. O registro operacional tem uma única máquina de estados: o checkpoint publicado permite continuar uma entrega; SQLite local, quando implementado, coordena a execução atual e materializa esse mesmo contrato. Handoff explica decisões e referencia evidências; não é outra máquina de estados.

Selecionar uma entrega para desenvolvimento autoriza planejamento, contratos, checklist, implementação, testes permitidos, correções dentro do limite, revisão e transições técnicas no escopo. Encerrar uma etapa não cria uma aprovação humana. O usuário intervém em lacunas materiais de produto, experiência visual, mudança material, exceção crítica, risco não resolvido, operação fora da permissão e aceite funcional integrado. Limite de tentativas esgotado bloqueia a unidade, preservando independentes. Não renovar orçamento só por mudar de sessão.

Autorização de ferramenta é distinta de aprovação técnica. Produção, acesso a segredos, operação destrutiva e execução em recurso compartilhado exigem a permissão e proteção correspondentes. Agente revisor não corrige a própria revisão; o executor corrige e reapresenta evidências afetadas.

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

A aprovação visual registra item/projeto, identidade da decisão humana, data, commit/base, revisão dos requisitos, snapshot pertinente, escopo e gates. Critério mantém seu ID quando o texto muda, mas a evidência deve corresponder à sua revisão atual. Conferir a autoridade remota na entrada, retomada, antes de publicar e quando houver sinal de mudança; não reler a cada comando nem confiar indefinidamente numa cópia local.

## Checkpoint único

O arquivo de trabalho indicado pelo projeto guarda `work_item`, `unit`, `phase`, `current_stage`, `completed`, `checkpoints`, `visual`, `branch`, `base`, `requirements` e `norm_revision`. Branch/base podem ser nulas antes da atividade que exige código. `completed` contém somente etapas com checkpoint concluído e evidências verificáveis. `checkpoints` referencia gate, resultado e revisão; presença de Markdown não comprova conclusão.

Fases: `analysis`, `ready`, `development`, `done`. As etapas do projeto conservam seus identificadores. Na fase visual `analysis`, a atividade é frontend, mas especificação e frontend definitivo não estão concluídos. Ao aprovar, `phase=ready`, próxima atividade é planejamento/especificação, e `frontend` não entra em `completed`. Ao selecionar o card, `phase=development`; consolidar contratos e executar gates adiados antes de backend. Card sem impacto visual usa o mesmo contrato, com visual não aplicável e justificativa; em Analysis/Ready ainda sem branch, a próxima atividade é preparação (`project`), sem pular contratos ou etapas técnicas.

### Entrada e recuperação

1. Resolver univocamente card e unidade; carregar configuração e pacote normativo verificado.
2. Buscar branches remotas e registros estruturados do card; validar correspondência de item/unidade, branch e commit. Branch de subtask não é ambiguidade de branch do pai: o registro identifica seu papel.
3. Recuperar a mesma branch publicada e seu checkpoint/handoff/evidências. Worktree não é durável. Não criar nova branch antes dessa descoberta.
4. Validar campos, ordem, fase, checkpoints e referências ao código; reconciliar efeitos externos e processos ativos. Estado ausente não autoriza inferir etapa pelo nome de arquivo. Recuperar somente por registro explícito consistente; ambiguidade material bloqueia, sem apagar ou reiniciar trabalho.
5. Comparar requisitos, base, permissões e evidências; invalidar somente o que mudou. Atualizar branch publicada por merge, preservando o commit aprovado.
6. Continuar a última atividade não concluída. Aprovação humana já válida não é pedida novamente. Resultado incerto de escrita exige consulta antes de repetição.

Uma cópia de trabalho é descartável; publicá-la em checkpoints e ao encerrar sessão. Antes de trocar de máquina, suspender a execução anterior e confirmar processos/reservas. SQLite local não oferece lock entre máquinas. Execução distribuída simultânea permanece evolução futura, com coordenação compartilhada a projetar e validar.

## Evidências

Separar cache local de retratos/diffs, recibos compactos duráveis no handoff da branch e logs extensos locais. Recibo é produzido pelo executor do comando, identifica unidade, gate, comando literal, resultado, início/fim, entradas/hashes, versões de ferramentas/configuração, base e código de referência. Recibo sem execução não existe; hash sozinho não comprova sucesso. Segredos e logs extensos não entram em Git.

Validar por conteúdo relevante, não por igualdade artificial de HEAD. O commit que adiciona o recibo não pode fazer parte de suas próprias entradas. O checkpoint referencia o recibo; a combinação publicada deve conservar os hashes validados. Alterações em código, scripts de gate, dependências, configuração ou comando pertinentes invalidam. Outro runtime/máquina revalida versões e contexto de execução; incompatibilidade pede execução do gate afetado, não reconstrução da entrega.

Depois de integradas as entregas, preservar um resumo durável com referências às evidências na história da branch/PR e commits. Antes de remover handoff da árvore de produto, confirmar publicação da evidência e guardar no PR/card o commit anterior à limpeza. A limpeza pode alterar apenas artefatos de trabalho excluídos das entradas do produto. Confirmar novamente o escopo final; não apagar o único exemplar antes da persistência remota. Não criar branch separada de evidências.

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
