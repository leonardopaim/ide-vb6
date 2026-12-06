# Navegação por objetos e procedimentos VB6

## Painel de execução

**Próxima etapa — concluída. As cinco specs passaram no QA.**

| Etapa | Status | Tarefas | Testes da etapa |
| --- | --- | --- | --- |
| 1 · Índice de procedimentos | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Objetos e interface | 🟢 | **6** · 01:🟢 · 02:🟢 · 03:🟢 · 04:🟢 · 05:🟢 · 06:🟢 | 🟢 3/3 |
| 3 · Integração com Monaco | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 4/4 |
| 4 · QA e documentação | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

| Situação | Specs e ação |
| --- | --- |
| Validadas | 01 a 05 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas ou com refinamento pendente | Nenhuma |

⚪ Pendente · 🟡 Parcial ou em andamento · 🔴 Falha · 🟢 Validada · ⚫ Tarefa sem evidência.
Para executar, envie a primeira linha do [PROMPT.md](PROMPT.md) no chat original.

## Problema e objetivo

Hoje a [pesquisa do projeto](../pesquisa-e-substituicao/README.md) localiza texto. O cabeçalho em `src/renderer/src/App.vue:411` ainda não mostra a rotina sob o cursor. Em um formulário extenso, procurar por Click mistura declarações, chamadas e comentários.

`Hoje → procurar texto → conferir os acertos → encontrar a declaração`

`Com os combos → escolher cmdSalvar → escolher Click → ir a cmdSalvar_Click`

`Com o teclado → Ctrl+Shift+O → digitar total → escolher Total (Let) → ir à declaração`

A barra fica logo acima do código, com Objeto à esquerda e Procedimento à direita. Ao entrar no corpo de uma rotina, os dois campos passam a refletir o cursor. A lista rápida consulta toda a aba, independentemente do objeto escolhido.

## Histórias de usuário

| ID | Prioridade | Como desenvolvedor, quero | Prova independente |
| --- | --- | --- | --- |
| HU-1 | P1 | Escolher uma rotina ou um acessor sem procurar pelo nome completo | Ir a Total (Let) em uma classe que também declara Total (Get) |
| HU-2 | P2 | Ver objetos e eventos já escritos no formulário | Selecionar cmdSalvar e navegar para Click sem criar código |
| HU-3 | P3 | Filtrar todas as rotinas da aba pelo teclado | Abrir a lista a partir de um controle, filtrar outra rotina e confirmar com Enter |

## Decisões e alternativas

| Origem | Decisão | Motivo |
| --- | --- | --- |
| Usuário | Mostrar apenas eventos implementados | Evita inserir rotinas durante a navegação. Geração de eventos exigiria conhecer assinaturas e bibliotecas. |
| Usuário | Listar (Geral), objeto principal quando aplicável, controles e variáveis WithEvents, inclusive sem evento | Permite descobrir objetos mesmo sem código associado. |
| Usuário | Ctrl+Shift+O abre uma lista filtrável da aba inteira | Dá acesso direto a outra rotina sem percorrer os dois combos. |
| Proposta de interação | Escolher o objeto só filtra. Escolher a rotina move o cursor e devolve foco ao editor | Evita saltos durante a exploração e preserva a seleção até a confirmação. |
| Proposta técnica | Análise textual tolerante no renderer, usando o rascunho da aba ativa | Funciona sem VB6 instalado e sem reler arquivos. Um índice semântico de todo o projeto ampliaria o escopo. |

A [janela de código documentada pela Microsoft para VBA](https://learn.microsoft.com/en-us/office/vba/language/reference/user-interface-help/code-window) serve como referência visual para a dupla objeto/procedimento. A entrega segue as decisões acima para o editor VB6.

## Requisitos funcionais

- **FR-001** O índice deve reconhecer Sub, Function e Property Get, Let e Set, inclusive escopo implícito, Public, Private, Friend e Static, sem distinguir caixa e preservando a grafia.
- **FR-002** O combo Objeto deve reunir (Geral), raiz aplicável, controles aninhados, menus, arrays de controles sem duplicação e variáveis WithEvents declaradas no componente.
- **FR-003** O combo Procedimento deve oferecer (Declarações) e rotinas gerais em (Geral), ou os eventos implementados do objeto selecionado. Deve distinguir acessores e homônimos e indicar quando não há eventos.
- **FR-004** Confirmar um destino deve revelar sua declaração no Monaco, colocar o cursor no início do identificador e devolver o foco ao código. Um destino inválido deve ser recusado.
- **FR-005** A barra deve acompanhar a posição do cursor, inclusive após pesquisa, edição, desfazer, refazer, troca de aba e reinterpretação. Atualização automática não deve mover o cursor.
- **FR-006** Ctrl+Shift+O deve abrir uma lista filtrável de todas as rotinas da aba, com setas, Enter e Escape. Cancelar deve preservar aba, cursor, seleção e rolagem.
- **FR-007** Os controles devem usar nomes acessíveis em português, indicar estados vazio e em atualização e permanecer utilizáveis no tamanho mínimo da janela. Sem aba, os comandos devem ficar indisponíveis.

## Requisitos não funcionais

- **NFR-001** Navegar deve usar exclusivamente o texto lógico em memória. Deve produzir zero escritas, leituras adicionais do fonte, mudanças de revisão, marcações de alteração ou entradas de desfazer.
- **NFR-002** A IDE deve descartar índices, comandos e eventos de outra aba, geração ou versão e liberar observadores e temporizadores no descarte.
- **NFR-003** Mover o cursor deve consultar o índice existente sem reanalisar o arquivo. Edições rápidas devem ser agrupadas e a navegação deve continuar disponível em fontes incompletos após a atualização.

## Critérios de sucesso

- **CS-1** Na amostra de 05, obter 7 objetos incluindo (Geral), 8 rotinas e 4 eventos associados. Nenhum falso procedimento vindo de designer, literal, comentário ou Declare.
- **CS-2** Acertar as 8 declarações por combo e lista, com linha e coluna exatas. Dez trocas de aba sem salto indevido, perda de seleção, rascunho ou histórico.
- **CS-3** Em 10 mil linhas com 500 rotinas, 100 movimentos de cursor geram zero reanálises. Uma rajada de 20 edições a intervalos de 20 ms gera uma análise final. Nenhuma ação antiga navega para a posição errada.

## Contratos entre componentes

Tipos e operações C1–C4 **(novos)** em `src/renderer/src/procedure-types.ts` **(novo)**. São internos ao renderer. Reutilizar SourceKind de `src/shared/workspace.ts:3` e OpenTab de `src/renderer/src/tab-session.ts`. Nenhum canal IPC novo.

- **C1 · Entrada e posições.** `DocumentStamp { key: string, generation: number, editVersion: number }`. `ProcedureInput { stamp, kind, text }` usa DocumentState.text normalizado em LF. Posições `{ lineNumber, column }` começam em 1, colunas UTF-16. `scanProcedures(input)` retorna stamp, posição de declarações, linhas lógicas de código com mapeamento físico, limites do designer e rotinas em ordem de origem. Cada rotina tem id local, nome completo, categoria, visibilidade, indicador Static, posição do nome e intervalo físico inclusivo da assinatura ao fim.
- **C2 · Catálogo.** `buildProcedureIndex(input, scan)` devolve `ProcedureIndex { stamp, declarations, objects, procedures }`. Objeto com id, rótulo, categoria e prefixo. Rotina conserva os dados de C1 e ganha objectId e rótulo de exibição. IDs únicos por posição e categoria no índice, nunca só pelo nome. `contextAt(index, position)` devolve objeto e rotina sob o cursor ou (Geral)/(Declarações). Os intervalos ficam em ordem de origem, a apresentação em ordem alfabética.
- **C3 · Barra.** `ProcedureBar` recebe index ou null, contexto atual e estado de bloqueio. Expõe `openQuickList()` e emite `navigate({ stamp, targetId })` ou cancelamento. Reservar `declarations` para o início das declarações. A lista não recebe o texto integral. A escolha manual do objeto vigora até novo movimento de cursor, mudança de aba ou índice. Selecionar um objeto sem eventos mantém o editor intacto.
- **C4 · Monaco.** `CodeViewer` emite posição e stamp após sincronizar o modelo e ao mover o cursor principal. Expõe `revealProcedure(stamp, position): boolean`. O controlador resolve o ID no índice corrente e revalida a identidade antes do salto. Rejeitar posição fora do modelo em vez de ajustá-la automaticamente. Não reaproveitar comandos de busca que selecionam texto.

## Limites e riscos

A associação é uma inferência textual pelo prefixo de uma Sub e por objetos declarados. Uma Sub auxiliar com o mesmo padrão pode aparecer como evento. Sem metadados COM, não validar assinaturas nem inventar eventos disponíveis. Em caso ambíguo manter a rotina acessível em (Geral). Não avaliar compilação condicional. Exibir declarações alternativas com suas linhas.

Ficam fora geração de código, designer visual, catálogo de eventos de bibliotecas, navegação entre arquivos, análise semântica completa, IntelliSense, compilação e alteração do formato de armazenamento.

## Ordem de execução

| Etapa | Spec | Depende de | Reserva de escrita | Cobertura |
| --- | --- | --- | --- | --- |
| 1 | [01 · Índice](01-indice-de-procedimentos.md) | — | Tipos, scanner e testes | FR-001, NFR-001, NFR-003 |
| 2 | [02 · Objetos e eventos](02-objetos-e-eventos.md) | 01 | Catálogo, contexto e testes | FR-002, FR-003, FR-005 |
| 2 | [03 · Combos e lista rápida](03-combos-e-lista-rapida.md) | 01 | Barra, apresentação e testes | FR-003, FR-004, FR-006, FR-007 |
| 3 | [04 · Integração](04-integracao-monaco.md) | 01, 02, 03 | Controlador, janela, Monaco e testes | FR-004 a FR-007, NFR-001 a NFR-003 |
| 4 | [05 · QA](05-validacao-integrada.md) | 01 a 04 | README raiz, build e Electron | HU-1 a HU-3, CS-1 a CS-3 |

Somente 02 e 03 podem executar em paralelo após o congelamento de C1–C4. A interface usa amostras tipadas durante a etapa 2. O orquestrador integra e executa as verificações de encerramento na raiz. O [guia de uso](../../README.md) foi atualizado em 05. Preservar os fluxos de [abas](../abas-e-salvar-todos/README.md), pesquisa e salvamento.

## Baseline e histórico

05/12/2026 · Base local em main, branch de planejamento `codex/navegacao-por-procedimentos`. npm run verify aprovou tipos, build e 110 testes com uma junção NTFS pulada no sandbox. A repetição de npm test com suporte a junções passou 111/111. Janela não executada nesta rodada de planejamento.

Responsável atual — orquestrador local. Somente o orquestrador altera o painel. Registrar por tentativa título, hora, reservas, alias, evidências de T01–T03 e notas de passagem. Conforme [AGENTS.md](../../AGENTS.md), guardar host e IDs reais em `.local/chats.json`, ignorado pelo Git. No painel usar somente aliases, inclusive na retomada.

| Data | Etapa | Responsável | Evidência ou próxima ação |
| --- | --- | --- | --- |
| 05/12/2026 BRT | Planejamento | Chat original | Três decisões confirmadas. 01 pronta. Nenhum executor de implementação iniciado. |
| 05/12/2026 20:27 -03:00 | Execução | Orquestrador local | Base 111/111 e tipos aprovados. Branch codex/navegacao-por-procedimentos sem mudanças prévias de código. Catálogo do Codex vazio, entregas isoladas e integração na raiz. Tentativa 1 · 01 · Índice de procedimentos VB6 reserva tipos, scanner e testes. |
| 05/12/2026 20:27 -03:00 | Execução | Orquestrador local | 01 · tentativa 1 · navegacao-por-procedimentos-chat-01 · atribuição registrada localmente. |
| 05/12/2026 20:35 -03:00 | Execução | Orquestrador local | 01 T01–T03 em validação na raiz. Contratos C1–C4 conferidos em procedure-types.ts. |
| 05/12/2026 20:35 -03:00 | Execução | Orquestrador local | 01 T01–T03 aprovadas. npm test 122/122 e npm run typecheck passaram, incluindo as 8 posições de 05. Contratos de scanProcedures, BuildProcedureIndex, ContextAt e barra congelados. Tentativa 1 · 02 · Objetos e eventos VB6 reserva procedure-index e testes. 03 · Combos e lista VB6 reserva ProcedureBar, procedure-presentation e testes. Build e Electron da raiz reservados ao orquestrador. |
| 05/12/2026 20:36 -03:00 | Execução | Orquestrador local | 02 · tentativa 1 · navegacao-por-procedimentos-chat-02 · atribuição registrada localmente. |
| 05/12/2026 20:36 -03:00 | Execução | Orquestrador local | 03 · tentativa 1 · navegacao-por-procedimentos-chat-03 · atribuição registrada localmente. |
| 05/12/2026 20:36 -03:00 | Execução | Orquestrador local | Reaberta a validação de 01 por perda de modificadores em assinaturas continuadas antes de Sub ou Function. C1–C4 permanecem estáveis. A integração de 02 e 03 aguarda a correção. |
| 05/12/2026 20:36 -03:00 | Execução | Orquestrador local | 01 T01–T03 revalidadas. O teste reproduziu duas visibilidades implícitas indevidas. Corrigida a continuação de modificadores, mantendo a posição física do nome. npm test 123/123 e npm run typecheck passaram. Liberada a integração de 02 e 03 com o scanner corrigido. |
| 05/12/2026 20:43 -03:00 | Execução | Orquestrador local | 02 recebida em validação. Catálogo e testes integrados na raiz. Amostra do executor com 7 objetos, 8 rotinas e 4 eventos. |
| 05/12/2026 20:44 -03:00 | Execução | Orquestrador local | 03 recebida em validação. Integrados barra, apresentação e testes. Ensaio do executor corrigiu opção vazia de objetos sem eventos. |
| 05/12/2026 20:45 -03:00 | Execução | Orquestrador local | 02 e 03 T01–T03 aprovadas. Catálogo e apresentação compatíveis, detalhe de instância da raiz incluído em C2 e na barra. npm run verify passou em tipos, build e 139 testes, mais 1 pulado por junção NTFS. Repetição npm test fora da restrição passou 140/140. Tentativa 1 · 04 · Integração da navegação VB6 reserva App.vue e style.css. Orquestrador reserva CodeViewer, controlador e testes, build e Electron. |
| 05/12/2026 20:45 -03:00 | Execução | Orquestrador local | 04 · tentativa 1 · navegacao-por-procedimentos-chat-04 · atribuição registrada localmente. |
| 05/12/2026 20:46 -03:00 | Execução | Orquestrador local | 04 T01 aprovada nos 4 testes locais do controlador. T02 e T03 em integração. CS-3 com relógio controlado passou com 500 rotinas, 100 movimentos sem análise e 20 edições com uma análise final. |
| 05/12/2026 20:55 -03:00 | Execução | Orquestrador local | 04 recebida em validação. Ensaio isolado registrou 53 px para o editor com pesquisa aberta. CSS ajustado na entrega para manter área de código em janela pequena. |
| 05/12/2026 20:58 -03:00 | Execução | Orquestrador local | 04 em validação. Tipos, build e npm start aprovados. Após 143 testes e 1 pulado, primeira repetição teve falha pontual em source-store.test.ts:42, repetição integral passou 144/144. Electron aprovou 16 saltos e 10 trocas. Roteiro corrigido para renomear apenas um identificador pois insertText com pontuação produziu várias operações de desfazer. |
| 05/12/2026 20:58 -03:00 | Execução | Orquestrador local | 04 T01–T03 aprovadas. npm run verify, npm test 144/144 na repetição e npm start responsivo. Electron validou coordenadas por combo e lista, seleção da pesquisa, 10 trocas, filtro, Escape, versão após nextTick, renomear e desfazer/refazer, fechar, reinterpretar e substituir. Tentativa 1 · 05 · QA da navegação VB6 reserva README raiz em cópia ao executor. Orquestrador reserva build, Electron e QA na raiz. |
| 05/12/2026 20:59 -03:00 | Execução | Orquestrador local | 05 · tentativa 1 · navegacao-por-procedimentos-chat-05 · atribuição registrada localmente. |
| 05/12/2026 21:01 -03:00 | Execução | Orquestrador local | 05 T01 e T02 aprovadas na raiz. npm run verify com junções NTFS passou 144/144, sem pulos, tipos e build aprovados. Sem alterações em main, preload ou IPC. npm start abriu e encerrou uma janela responsiva. Electron compilado com diálogo de arquivo, teclado, clique e seleção simulados em cópias temporárias. CS-1 confirmou 7 objetos, 8 rotinas e 4 eventos, controles vazios, array único e WithEvents. CS-2 confirmou Declarações em 18/1 e as oito coordenadas pelas duas vias, sem nova leitura ou escrita, dez alternâncias e seleção preservada. Conferidos .frm, .bas, .cls, .ctl e .dsr, Get/Let/Set, renomeação, assinatura incompleta, substituição, desfazer, refazer, reinterpretação e fechamento. Bytes intactos até Ctrl+S, uma única gravação explícita. CS-3 repetido na suíte. Inspeção visual das capturas e ensaio adicional em 730 × 490 com pesquisa aberta, Tab, setas, Escape, Enter e salto para 48/21. Regressão de pesquisa e Ctrl+Shift+S passou inclusive com falha parcial esperada. |
| 05/12/2026 21:04 -03:00 | Execução | Orquestrador local | 05 recebida em validação. Guia integrado e conferido com a janela. O teste pontual de armazenamento da etapa 3 também passou em cinco repetições isoladas. |
| 05/12/2026 21:04 -03:00 | Execução | Orquestrador local | 05 T01–T03 aprovadas. Guia e atalhos conferidos, 26 links locais e scripts válidos. 15 tarefas concluídas, nenhuma pendência de QA. |
