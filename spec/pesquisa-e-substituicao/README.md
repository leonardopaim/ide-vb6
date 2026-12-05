# Pesquisa e substituição no projeto VB6

## Painel de execução

**Próxima etapa — concluída. As cinco specs passaram no QA.**

| Etapa | Status | Tarefas | Testes da etapa |
| --- | --- | --- | --- |
| 1 · Contratos e busca literal | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Leitura e painel | 🟢 | **6** · 01:🟢 · 02:🟢 · 03:🟢 · 04:🟢 · 05:🟢 · 06:🟢 | 🟢 3/3 |
| 3 · Navegação e substituição | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 4/4 |
| 4 · QA e documentação | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

| Situação | Specs e ação |
| --- | --- |
| Validadas | 01 a 05 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas ou com refinamento pendente | Nenhuma |

⚪ Pendente · 🟡 Em andamento ou parcial · 🔴 Falha · 🟢 Validada · ⚫ Sem evidência de tarefa.
Para iniciar, envie a primeira linha do [PROMPT.md](PROMPT.md) no chat original.

## Problema e objetivo

O Monaco oferece pesquisa local em `src/renderer/src/CodeViewer.vue:5`. Hoje, para conferir onde um nome aparece, é preciso repetir a busca em cada componente. Em grupos, um fonte pode pertencer a vários projetos.

`Hoje → abrir arquivo → pesquisar → repetir em cada aba`

`Proposta → escolher escopo → pesquisar → navegar ou revisar prévia → substituir nas abas → salvar quando quiser`

## Histórias

| ID | Prioridade | Como desenvolvedor VB6, quero | Prova independente |
| --- | --- | --- | --- |
| HU-1 | P1 | Encontrar texto em todos os fontes, incluindo rascunhos | Buscar uma alteração inédita e um arquivo fechado no mesmo grupo |
| HU-2 | P2 | Ir da lista até a ocorrência exata | Ativar o segundo resultado da mesma linha e conferir a seleção |
| HU-3 | P3 | Revisar e substituir uma ocorrência ou todas | Confirmar, desfazer por arquivo e comparar o disco antes de salvar |

## Requisitos funcionais

- **FR-001** A IDE deve pesquisar todos os .bas, .cls, .frm, .ctl e .dsr do catálogo, incluindo texto bruto de designers, comentários e strings, com grupo inteiro por padrão e filtro por projeto em .vbg.
- **FR-002** A pesquisa deve preferir o conteúdo atual de cada aba, inclusive reinterpretações, ler os demais fontes sem abri-los e contar cada destino canônico uma vez dentro do escopo.
- **FR-003** O usuário deve poder pesquisar texto literal em uma linha, com opções independentes de diferenciar maiúsculas e de palavra inteira, ambas desligadas inicialmente.
- **FR-004** O painel deve agrupar por arquivo, distinguir homônimos, exibir quantidade de ocorrências e arquivos, caminho, linha, coluna, trecho destacado, progresso, cancelamento, falhas de leitura e estado sem resultados.
- **FR-005** Clique ou Enter em um resultado deve ativar ou abrir a aba, revelar a linha, selecionar o trecho exato e focar o Monaco mantendo a lista disponível.
- **FR-006** A IDE deve apresentar prévia de antes e depois, totais de ocorrências e arquivos e confirmação para substituir uma ocorrência ou todas as correspondências válidas da pesquisa completa. Texto de reposição vazio deve excluir o trecho.
- **FR-007** A confirmação deve alterar somente os modelos das abas afetadas, abrir as necessárias, agrupar a operação em um desfazer por arquivo e preservar edições anteriores. Cancelar a prévia deve manter abas e disco intactos.
- **FR-008** A IDE deve impedir ações sobre posições obsoletas, sinalizar arquivos ignorados e permitir atualizar a busca. Uma busca cancelada ou incompleta deve bloquear Substituir todos.

## Requisitos não funcionais

- **NFR-001** A leitura deve aceitar apenas IDs do catálogo da janela autorizada, sem alterar revisões de edição ou registrar consultas e fontes em logs.
- **NFR-002** O fluxo deve preservar codificação, BOM, quebras mistas, histórico, conflitos, confirmações de saída e atalhos existentes, inclusive Ctrl+F e Ctrl+H locais.
- **NFR-003** A varredura deve ceder o controle entre arquivos, permitir cancelamento e ignorar respostas tardias de outra consulta ou catálogo. Deve limitar os trechos renderizados por vez sem truncar o conjunto substituível.

## Critérios de sucesso

- **CS-1** No grupo da spec 05, a busca inicial retorna exatamente 5 ocorrências em 3 destinos, sem abrir abas adicionais ou invalidar a revisão de gravação.
- **CS-2** Clique e Enter acertam as duas ocorrências da mesma linha, inclusive após caracteres fora do plano básico Unicode. Zero saltos para posições desatualizadas.
- **CS-3** Na prévia completa, 5 trocas em 3 abas, zero escritas antes de salvar, um desfazer por aba e zero alterações em manifestos ou recursos. Uma alteração concorrente detectada antes de aplicar impede todo o lote.

## Decisões e alternativas

| Origem | Decisão e motivo |
| --- | --- |
| Usuário | Abrir os afetados como rascunhos permite revisar, desfazer e usar Salvar todos. Gravar diretamente os fechados ou todo o lote anteciparia a persistência e poderia incluir edições anteriores. |
| Usuário | Texto literal, caixa e palavra inteira atendem à primeira versão. Expressões regulares e capturas ficam para outra entrega. |
| Usuário | Grupo inteiro com filtro opcional permite tanto rastrear dependências quanto limitar mudanças a um projeto. Um fonte compartilhado continua sendo o mesmo arquivo. |
| Proposta técnica | Painel inferior recolhível e atalhos Ctrl+Shift+F e Ctrl+Shift+H preservam a busca local e o espaço do explorador. |
| Proposta técnica | Uma leitura por vez, sob demanda, evita manter um índice persistente. Erro de leitura permite consultar os demais resultados e substituir uma ocorrência válida. Exigir cobertura completa para o lote evita omissões silenciosas. |

Ficam fora do escopo busca multilinha, renomeação semântica, arquivos fora do catálogo, manifestos, binários, seleção arbitrária de subconjuntos, gravação automática e desfazer global entre arquivos.

## Contratos entre componentes

Todos os símbolos desta seção são novos, salvo os tipos e métodos existentes identificados explicitamente. Definições compartilhadas em `src/shared/search.ts` **(novo)**.

- C1 · `SearchQuery { term: string, matchCase: boolean, wholeWord: boolean, projectIndex: number | null }`. Índice em `Workspace.projects` do catálogo atual ou null para todos. Rejeitar índice inválido, termo vazio e CR/LF. Espaços são literais. Operar no texto normalizado em LF como `DocumentState.text`. Palavra usa letras, marcas, números Unicode e sublinhado como caracteres internos. Comparação Unicode sem distinguir caixa por padrão, preservando acentos e offsets originais.
- C2 · `SearchHit { start: number, end: number, line: number, column: number, matched: string, preview: string, highlightStart: number }`. Intervalo UTF-16 desde zero, fim exclusivo. Linha e coluna Monaco desde 1. Destaque relativo ao início do trecho. `findMatches(text, query): SearchHit[]` retorna ocorrências não sobrepostas da esquerda para a direita. `planEdits(text, hits, replacement)` valida intervalos e texto e produz edições literais em ordem decrescente. Rejeitar CR/LF na reposição. Ignorar trocas idênticas e excluir essas trocas da contagem da prévia.
- C3 · `EditingWorkspaceApi.inspectSource(id: string): Promise<SearchSource>` via `workspace:inspect-source`. `SearchSource { documentKey: string, text: string }` usa a chave existente e texto decodificado com quebras originais. Sem token de gravação. Erro por ID tratado pelo consumidor. Contrato implementado nas duas pontas em 02.
- C4 · `SearchGroup { id: string, documentKey: string, path: string, text: string, generation: number | null, editVersion: number | null, hits: SearchHit[] }`. Guardar texto LF apenas dos destinos com resultados durante a consulta. Versões nulas indicam origem fechada. `SearchRun` reúne número crescente, consulta, grupos, falhas por ID, progresso e estado `idle | running | complete | partial | cancelled | stale`. Ordem do explorador, depois posição. Ao trocar catálogo, descartar tudo. Comparar chave e conteúdo integral antes de usar posições, mais geração e versão de abas de origem. Ao abrir um resultado fechado, vincular a nova versão se idêntico.
- C5 · `SearchPanel` recebe projetos, execução e estado de bloqueio. Emite pesquisar, cancelar, navegar, preparar prévia, confirmar, cancelar prévia e fechar. Identificar alvos pelo número da execução, chave e início, ou todos. Prévia imutável vinculada à consulta, alvos e reposição. Qualquer mudança nesses dados invalida a confirmação. O controlador valida novamente antes de editar. `CodeViewer` expõe revelar e aplicar por chave e geração ao controlador. Nenhum caminho de disco fornecido pelo painel autoriza leitura ou escrita.

O lote abrange exatamente o conjunto exibido na prévia. A confirmação revalida todos os arquivos alvo antes da primeira edição. Não faz outra varredura para incluir ocorrências novas em arquivos sem resultados. Atualizar a busca refaz o conjunto. Se uma aba de origem for fechada, reinterpretada ou editada, invalidar seus resultados e a prévia associada. Uma falha de leitura em outra referência ao mesmo destino não autoriza repetir a substituição.

## Ordem de execução

| Etapa | Spec | Depende de | Escrita exclusiva | Cobertura |
| --- | --- | --- | --- | --- |
| 1 | [01 · Contratos e motor](01-motor-literal.md) | — | Tipos, motor e testes de busca | FR-003, FR-006, NFR-002 |
| 2 | [02 · Leitura](02-leitura-segura.md) | 01 | Armazenamento, IPC, preload e API | FR-001, FR-002, NFR-001 |
| 2 | [03 · Painel](03-painel-de-resultados.md) | 01 | Painel e apresentação | FR-004 a FR-006, FR-008, NFR-003 |
| 3 | [04 · Integração](04-integracao-e-substituicao.md) | 01, 02, 03 | Janela, sessão, controlador, Monaco e build | FR-001 a FR-008, NFR-001 a NFR-003 |
| 4 | [05 · QA](05-validacao-integrada.md) | 01 a 04 | README raiz, build e Electron | HU-1 a HU-3, CS-1 a CS-3 |

Somente 02 e 03 podem executar em paralelo, com C1–C5 congelados. O orquestrador reserva a saída de build e executa os encerramentos integrados descritos nas fatias. Cada etapa exige aprovação da anterior. O [README de operação](../../README.md) receberá instruções na 05. Manter as garantias de [abas e salvamento](../abas-e-salvar-todos/README.md).

## Baseline e histórico

05/12/2026 · npm test passou 71/71 fora do sandbox após 70 aprovações e um teste pulado dentro dele. npm run typecheck passou. Build e janela não medidos nesta rodada de planejamento. Pasta sem repositório Git.

Responsável atual — orquestrador local. Somente o orquestrador atualiza o painel. Registrar antes de distribuir cada tentativa o título, data, hora, reservas e depois host e ID. Preservar resultados por tarefa, notas de passagem e trocas de responsável.

| Data e hora | Spec e tentativa ou etapa | Evento e responsável | Reserva, evidência ou ação pendente |
| --- | --- | --- | --- |
| 05/12/2026 16:44 BRT | Planejamento | Chat original | Três escolhas confirmadas. 01 pronta. Nenhum executor de implementação iniciado. |
| 05/12/2026 17:15 -03:00 | Execução | Orquestrador local | Tentativa 1 · 01 · Motor de pesquisa VB6. Reserva dos tipos, motor e testes ao executor. Base 71/71 e tipos aprovados. Sem repositório Git e sem projetos cadastrados no Codex. Chats locais com entregas isoladas e integração na raiz pelo orquestrador. |
| 05/12/2026 17:15 -03:00 | Execução | Orquestrador local | 01 · tentativa 1 · local · pesquisa-e-substituicao-chat-01 |
| 05/12/2026 17:21 -03:00 | Execução | Orquestrador local | 01 entregue em validação. C1–C5 em src/shared/search.ts. findMatches, planEdits, validateSearchQuery e normalizeSearchText em search-engine.ts. |
| 05/12/2026 17:21 -03:00 | Execução | Orquestrador local | 01 T01–T03 aprovadas. npm test 83/83, npm run typecheck aprovado. Tentativa 1 · 02 · Leitura de pesquisa VB6 reserva testes de armazenamento, workspace.ts e preload. Orquestrador reserva source-store.ts e main/index.ts. 03 · Painel de pesquisa VB6 reserva componente, apresentação e testes. Build na raiz com o orquestrador. |
| 05/12/2026 17:21 -03:00 | Execução | Orquestrador local | 02 · tentativa 1 · local · pesquisa-e-substituicao-chat-02 |
| 05/12/2026 17:22 -03:00 | Execução | Orquestrador local | 03 · tentativa 1 · local · pesquisa-e-substituicao-chat-03 |
| 05/12/2026 17:26 -03:00 | Execução | Orquestrador local | 02 T01–T03 recebidas em validação com o handler e o armazenamento da raiz. Cinco testes novos cobrem revisão, alias, catálogos, conflito e falha de leitura. |
| 05/12/2026 17:26 -03:00 | Execução | Orquestrador local | 02 aprovada na raiz com npm test 88/88, tipos, build e ensaio IPC Electron de recusa de caminho, ID inválido e resposta de catálogo revogado. Etapa 2 aguarda 03. |
| 05/12/2026 17:32 -03:00 | Execução | Orquestrador local | 03 entregue em validação. Conferidos contratos do painel, agrupamento, paginação e foco. |
| 05/12/2026 17:32 -03:00 | Execução | Orquestrador local | 02 e 03 T01–T03 validadas na raiz. npm test 96/96, npm run typecheck e npm run build aprovados. Electron isolado de 03 validou Escape, paginação 100 + 1 e confirmação única. Tentativa 1 · 04 · Integração da pesquisa VB6 reserva App.vue e style.css ao executor. Orquestrador reserva controlador, testes, CodeViewer, editor-models, proteção de rascunhos, build e Electron. |
| 05/12/2026 17:32 -03:00 | Execução | Orquestrador local | 04 · tentativa 1 · local · pesquisa-e-substituicao-chat-04 |
| 05/12/2026 17:38 -03:00 | Execução | Orquestrador local | 04 em validação integrada. Controlador e adaptador Monaco ligados ao painel do executor. 11 cenários de controle, inclusive pré-verificação completa e interrupção parcial. |
| 05/12/2026 17:40 -03:00 | Execução | Orquestrador local | 04 T01–T03 aprovadas. npm test 107/107, npm run typecheck, npm run build e npm start passaram. Electron validou navegação, Escape, exclusão individual, cancelamento, falha parcial, divergência no último destino, lote, desfazer e gravação explícita. Enter exigiu keyDown, char e keyUp no ensaio. Tentativa 1 · 05 · QA da pesquisa VB6 reserva README raiz em cópia ao executor. Orquestrador reserva Electron, build e matriz de QA na raiz. |
| 05/12/2026 17:40 -03:00 | Execução | Orquestrador local | 05 · tentativa 1 · local · pesquisa-e-substituicao-chat-05 |
| 05/12/2026 17:42 -03:00 | Execução | Orquestrador local | 05 T01 e T02 aprovadas. npm test 107/107 sem pulos, npm run typecheck, npm run build e npm start aprovados na raiz. Autorizações de frame e ID, revisões e descarte de consultas revisados. Electron compilado, IPC e modelos reais, seletor simulado, atraso de leitura controlado, dados temporários e inspeção visual das capturas. T03 em revisão. |
| 05/12/2026 17:42 -03:00 | Execução | Orquestrador local | CS-1 e CS-2 · Totais 5/4/3 no grupo/P1/P2, 3 com caixa e 7 sem filtros. Um alias por destino, rascunho preferido, clique e Enter nas colunas 9 e 3 da linha 2, janela estreita, HTML literal, vazio, zero acertos, paginação por teclado e 101 na prévia. Cancelamento durante leitura, troca de catálogo e posição obsoleta passaram. As recusas de IDs e do arquivo removido nos ensaios são esperadas. |
| 05/12/2026 17:42 -03:00 | Execução | Orquestrador local | CS-3 · Exclusão individual, Escape e desfazer confirmados. Alteração no último destino impediu todo o lote. Confirmadas cinco trocas em três abas sem gravação, desfazer e refazer por aba, cancelar saída, salvar e comparar bytes, inclusive quebras mistas, BOM e controles VBP/VBG/FRX/CTX. Também validados início sem abas, reabertura UTF-16 BE, falha isolada Windows-1252 e atalhos locais. Roteiros locais temporários em out, sem serviços externos. |
| 05/12/2026 17:45 -03:00 | Execução | Orquestrador local | 05 T03 aprovada. Manual integrado. 19 links locais, cinco scripts e 15 tarefas conferidos. Ensaio independente confirmou 5/4/3/3/7, posições e prévia. Roteiros da entrega anterior de abas e Salvar todos repetidos no Electron sem regressões. QA concluído sem pendências. |
