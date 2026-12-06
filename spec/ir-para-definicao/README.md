# Ir para definição e voltar no VB6

## Painel de execução

**Próxima etapa — concluída. As cinco specs passaram no QA.**

| Etapa | Status | Tarefas | Testes da etapa |
|---|---|---|---|
| 1 · Símbolos VB6 | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 2/2 |
| 2 · Resolução e retorno | 🟢 | **6** · 01:🟢 · 02:🟢 · 03:🟢 · 04:🟢 · 05:🟢 · 06:🟢 | 🟢 3/3 |
| 3 · Abas e interface | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 4/4 |
| 4 · QA e guia | 🟢 | **3** · 01:🟢 · 02:🟢 · 03:🟢 | 🟢 3/3 |

⚪ Pendente · 🟡 Parcial ou em andamento · 🔴 Falha · 🟢 Validada · ⚫ Tarefa sem evidência

| Situação | Specs e ação |
|---|---|
| Validadas | 01 a 05 |
| Em andamento | — |
| Prontas para iniciar | — |
| Aguardando | — |
| Bloqueadas / precisam de refinamento | Nenhuma |

Para executar, envie a primeira linha do [PROMPT](PROMPT.md) no chat original.

## Problema e resultado

Hoje → selecionar um nome → pesquisar texto → separar chamadas de declarações → localizar a aba de origem.

Com a entrega → posicionar o cursor → F12 → escolher somente se necessário → ler a declaração → Alt+Esquerda → retomar a edição.

| História | Prioridade | Prova independente |
|---|---|---|
| HU-1 Quero encontrar a declaração sob o cursor | P1 | Ir de uma chamada a uma Function em arquivo fechado e de um uso à variável local |
| HU-2 Quero controlar onde procurar e distinguir homônimos | P2 | Escolher um projeto do grupo ou listar dois resultados com o mesmo nome |
| HU-3 Quero retomar a leitura depois de vários saltos | P3 | Voltar duas vezes com seleção, cursor e rolagem preservados |

## Decisões e limites

- Usuário — F12 e Alt+Esquerda, rotinas, variáveis, constantes e tipos. Em grupos deve haver escolha de projeto. Havendo ambiguidade, listar projeto, arquivo, tipo e linha.
- Padrão proposto — em .vbg iniciar em “Projeto da aba ativa”. Oferecer ainda cada projeto carregado e “Todos os projetos”. Manter a escolha durante a sessão do catálogo. Em .vbp usar o único projeto sem seletor. Assim uma consulta local não inspeciona o grupo inteiro sem necessidade.
- Escopo de tipos — Type, Enum e seus membros, classes e componentes com nome VB_Name. Incluir parâmetros, variáveis locais, de módulo e WithEvents. Índice textual de declarações, sem executar VB6 ou carregar COM.
- Retorno — até 50 origens válidas, somente em memória. Ignorar origens editadas ou fechadas para evitar posicionar em linhas antigas. Sem avanço, reabertura automática, referências de uso, renomeação, autocomplete ou acesso a dependências externas.

## Requisitos

- FR-001 F12 deve identificar o nome sob o cursor e localizar declarações nas categorias acordadas, sem distinguir caixa.
- FR-002 A busca deve respeitar o seletor de projeto, a visibilidade e a identidade física dos fontes compartilhados.
- FR-003 A consulta completa com um destino deve revelar seu identificador. Com vários deve abrir uma lista navegável. Ausência, leitura parcial e cancelamento devem ter estados distintos.
- FR-004 A consulta deve usar o conteúdo atual das abas abertas e inspecionar os demais componentes do catálogo sem abri-los até a escolha.
- FR-005 Alt+Esquerda deve restaurar a origem do último salto bem-sucedido, inclusive na mesma aba.
- FR-006 A IDE deve cancelar comandos vencidos e preservar abas, seleção e foco em caso de desistência.
- FR-007 A interface deve ter nomes acessíveis e conviver com os atalhos, diálogos, busca, combos e compilação da v0.2.0.
- NFR-001 A navegação deve manter bytes, revisão de gravação das abas, rascunhos e histórico de desfazer intactos. Nenhum caminho arbitrário, IPC novo, log de conteúdo ou persistência do índice.
- NFR-002 O controlador deve conferir catálogo, pedido, chave, geração e versão antes de alterar a interface após operações assíncronas.
- NFR-003 A busca deve ser sob demanda, cancelável entre arquivos e analisar cada documento físico no máximo uma vez por consulta, sem reanalisar em movimentos do cursor.

## Contratos internos do renderer

Definir os tipos uma vez em `src/renderer/src/definition-types.ts` **(novo)**. Reusar DocumentStamp, ProcedurePosition e ProcedureRange de `src/renderer/src/procedure-types.ts:9`. Linhas e colunas UTF-16 a partir de 1, texto lógico LF.

- C1 · `symbolAt(text, position, kind)` retorna nome, qualificador simples opcional e intervalo ou null. `scanDefinitions(input: ProcedureInput)` retorna declarações com ID local, nome original, espécie, posição, visibilidade, contêiner e intervalo de escopo opcional. Para fonte fechado, usar chave real e zeros reservados no scanner, nunca tratá-los como geração de uma aba.
- C2 · `DefinitionScope` representa ativo, todos ou índice explícito do catálogo. Pedido com número crescente, catálogo, escopo, C1 da origem e stamp. Candidato com ID do pedido e ID local, documentKey, IDs do catálogo e projetos correspondentes, nome de arquivo, espécie, posição e stamp aberto ou instantâneo lógico fechado. Resultado completo, parcial ou cancelado com candidatos e falhas por arquivo. Não expor texto bruto à lista.
- C3 · `DefinitionOrigin` contém stamp, identidade do catálogo, visão independente do Monaco e posição principal. `createDefinitionHistory()` oferece push, peekValid, confirm, clear. O chamador confirma o ponto retornado somente após sucesso.
- C4 · `createDefinitionController` coordena goToDefinition, choose, cancel, back e reset. Adaptador do CodeViewer captura origem, revela posição validada e restaura visão. Lista emite apenas ID de pedido e candidato ou cancelamento. A sessão precisa validar a abertura antes de ativar uma aba. Detalhes em 04.

## Ordem de execução e provas

| Etapa | Specs | Dependências diretas | Testes obrigatórios do orquestrador |
|---|---|---|---|
| 1 | [01 · Declarações](01-declaracoes.md) | — | npm test e npm run typecheck |
| 2 | [02 · Projetos](02-resolucao.md) e [03 · Histórico](03-historico.md) em paralelo | 01 para ambas | npm run verify, contando suíte, tipos e build |
| 3 | [04 · Editor](04-editor.md) | 01, 02, 03 | Suíte, tipos, build e npm start com roteiro de integração |
| 4 | [05 · QA](05-qa.md) | 01, 02, 03, 04 | npm run verify, matriz Electron e revisão do guia |

CS-1 — acertar os 12 destinos da amostra de 05 e zero saltos em comentários e literais. CS-2 — acertar os quatro modos de escopo da amostra sem duplicar aliases e sem saltos automáticos ambíguos. CS-3 — restaurar duas origens consecutivas, descartar 100% dos pedidos antigos do roteiro e obter zero gravações. CS-4 — em 100 documentos únicos, no máximo 100 análises por consulta e zero análises em 100 movimentos sem F12.

## Base e histórico

05/12/2026 · Planejamento na branch codex/ir-para-definicao a partir da v0.2.0, commit 27a3e08. Base limpa e 47 testes de procedimentos, pesquisa e compilação aprovados em `node --test tests/procedure-*.test.ts tests/search-controller.test.ts tests/vb6-build.test.ts`. A versão publicada passou 147 testes. Nenhum resultado desta base conta como aceite da nova funcionalidade.

Consultar [navegação local](../navegacao-por-procedimentos/README.md), [pesquisa](../pesquisa-e-substituicao/README.md), [compilação](../gerar-exe/README.md) e [guia de uso](../../README.md). Atualizar o guia em 05. Somente o orquestrador atualiza o painel. Registrar data, alias, tentativa, reservas e evidências. IDs reais ficam em `.local/chats.json` ignorado pelo Git.

| Data | Etapa | Responsável | Evidência |
|---|---|---|---|
| 05/12/2026 22:46 -03:00 | Execução | Orquestrador local | Base 147/147 e tipos aprovados. Branch codex/ir-para-definicao limpa exceto pacote planejado. Catálogo Codex vazio, chats em cópias locais e integração na raiz. Tentativa 1 · 01 · Símbolos F12 VB6 reserva tipos, scanner e testes de definições e auxiliares do scanner de procedimentos. |
| 05/12/2026 22:46 -03:00 | Execução | Orquestrador local | 01 · tentativa 1 · ir-para-definicao-chat-01 · atribuição registrada localmente. |
| 05/12/2026 22:57 -03:00 | Execução | Orquestrador local | 01 recebida em validação. Scanner, tipos C1–C4, ajuste em procedure-scanner e testes. O executor conferiu as 12 origens e o caso de campos homônimos. |
| 05/12/2026 22:58 -03:00 | Execução | Orquestrador local | 01 T01–T03 aprovadas na raiz. npm test 154/154, npm run typecheck aprovado. C1–C4 em definition-types, symbolAt, scanDefinitions e definitionNamesMatch. Tentativa 1 · 02 · Resolução F12 VB6 reserva definition-resolver e testes. 03 · Histórico F12 VB6 reserva definition-history e testes. Recursos separados em cópias. |
| 05/12/2026 22:58 -03:00 | Execução | Orquestrador local | 02 · tentativa 1 · ir-para-definicao-chat-02 · atribuição registrada localmente. |
| 05/12/2026 22:58 -03:00 | Execução | Orquestrador local | 03 · tentativa 1 · ir-para-definicao-chat-03 · atribuição registrada localmente. |
| 05/12/2026 23:02 -03:00 | Execução | Orquestrador local | 03 recebida em validação. Histórico e testes integrados. O ensaio preparatório na raiz confirmou os 12 pontos de partida no Monaco da v0.2.0, sem antecipar o aceite dos destinos. |
| 05/12/2026 23:06 -03:00 | Execução | Orquestrador local | 02 recebida em validação. Consultas por documentKey e origem revisadas. 03 passou nos 9 testes de histórico na raiz. Verificação integrada de 02 e 03 iniciada. |
| 05/12/2026 23:07 -03:00 | Execução | Orquestrador local | 02 e 03 T01–T03 aprovadas. npm run verify passou 186/186, tipos e build. 12 destinos, visibilidade, escopos, aliases e 100 análises para 100 documentos, zero ao mover. Pilha de 50 com validação de stamp. Tentativa 1 · 04 · Interface F12 VB6 reserva DefinitionPicker.vue e testes próprios ao executor. Orquestrador reserva controlador, App, CodeViewer, tab-session, testes de integração, CSS global, build e Electron. |
| 05/12/2026 23:07 -03:00 | Execução | Orquestrador local | 04 · tentativa 1 · ir-para-definicao-chat-04 · atribuição registrada localmente. |
| 05/12/2026 23:08 -03:00 | Execução | Orquestrador local | 04 T01 e T02 em integração. Novo teste reproduziu lista vencida após alterar aba inativa. Corrigido descarte ao mudar as versões. Controlador e sessão passaram 24/24, incluindo abertura manual concorrente, revisão por alias, cancelamento e ausência de inspeção em comentário. Tipos aprovados. |
| 05/12/2026 23:17 -03:00 | Execução | Orquestrador local | 04 recebida em validação. Ensaio preliminar confirmou 12 coordenadas, retornos, quatro escopos, alias, três acessores, cancelamento de leitura lenta, seleção, reinterpretação e compilação simulada. Integrado o tratamento final de Escape do executor. |
| 05/12/2026 23:19 -03:00 | Execução | Orquestrador local | 04 validação final em andamento. npm run verify 196/196, tipos e build, teste isolado do seletor e npm start passaram. Após redimensionar, o ensaio não escreveu o rascunho e a imagem mostrou o cursor ainda na linha 3. Roteiro ajustado para confirmar foco e linha 1 antes de digitar. |
| 05/12/2026 23:20 -03:00 | Execução | Orquestrador local | 04 T02 reaberta. Reprodução duas vezes no Electron com A sem BOM, B com BOM e C sem BOM. Após dois retornos, A recuperou linha 102 com deslocamento vertical de 14 px. Os cabeçalhos medidos tinham 55 e 41 px. Ajustado layout do Monaco antes de restoreViewState. Ensaio de rascunho reforçado com confirmação do foco em cada aba após redimensionar. |
| 05/12/2026 23:23 -03:00 | Execução | Orquestrador local | 04 T01–T03 aprovadas. npm run verify 196/196 sem pulos, tipos e build, npm start responsivo e teste isolado do seletor aprovado. Corrigido arredondamento de 1 px medindo o retângulo real do editor. Electron confirmou retorno exato em A → B → C, seleção, CS-1/2, cancelamento, rascunho, reinterpretação, modal e bloqueio durante compilação simulada. Tentativa 1 · 05 · QA F12 VB6 reserva README da raiz ao executor em cópia. Orquestrador reserva build, Electron, dados temporários e painel. |
| 05/12/2026 23:23 -03:00 | Execução | Orquestrador local | 05 · tentativa 1 · ir-para-definicao-chat-05 · atribuição registrada localmente. |
| 05/12/2026 23:27 -03:00 | Execução | Orquestrador local | 05 em validação. Orquestrador repetiu npm run verify (196/196 sem pulos, tipos e build), seletor isolado (1/1) e npm start no Windows. CS-4 mediu 100 análises para 100 documentos com aliases, 101 inspeções por ID e zero análises em 100 movimentos. Cancelamento impediu a leitura seguinte. Revisão de C1–C4 sem novo IPC. Testes de pesquisa e procedimentos passaram. Uma rodada de compilação simulada excedeu a espera pela primeira linha do Monaco antes do teste de F12. Repetir isoladamente. |
| 05/12/2026 23:28 -03:00 | Execução | Orquestrador local | 05 T02. Electron automatizado sobre amostras descartáveis no Windows. CS-1 acertou 12/12 destinos e ignorou literal e comentário. CS-2 confirmou quatro escopos, escolha por teclado, cancelamento, três acessores, alias único e .vbp sem seletor. Inspeção visual das capturas de 730 × 490 com pesquisa e da escolha obrigatória em leitura parcial. CS-3 restaurou seleção e rolagem exata em duas voltas entre três abas, invalidou origens e consultas vencidas, preservou undo, redo, bytes e revisão, com zero escritas até o salvamento explícito. Suíte cobriu troca de catálogo e edição concorrente. Regressões de combos, atalhos, substituição, Salvar todos com falha parcial e saída aprovadas. |
| 05/12/2026 23:28 -03:00 | Execução | Orquestrador local | 05 T01–T03 validadas. Na repetição isolada houve UnknownVizError na captura. O roteiro temporário passou após dispensar a captura extra, manter a janela ativa e confirmar foco do Monaco. F12 bloqueado durante /MAKE simulado e liberado depois, com retorno correto. Arquivo ausente, seleção inválida e erro do compilador foram simulados intencionalmente. Guia integrado, 29 links locais conferidos, 15 tarefas concluídas, diff revisado sem dados privados. QA local encerrado, sem compilador real ou publicação. |
