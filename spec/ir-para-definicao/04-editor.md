# 04 — F12 e Alt+Esquerda no Monaco

## Objetivo e liberação

HU-1 a HU-3, FR-001 a FR-007 e NFR-001 a NFR-003 do [painel](README.md). Etapa 3 após 01, 02 e 03. Reservar build, Electron e amostras. Em `src/renderer/src/` reservar App.vue, CodeViewer.vue, tab-session.ts, style.css, `DefinitionPicker.vue` e `definition-controller.ts` **(novos)**. Reservar `tests/tab-session.test.ts` e `tests/definition-controller.test.ts` **(novo)**. Orquestrador responsável por identidade, abertura condicionada, histórico e integração. Em execução delegada, executor cuida do seletor, lista e estilos, com testes próprios.

## Desenho

Em `src/renderer/src/App.vue:315`, tratar F12 sem modificadores e Alt+ArrowLeft sem outros modificadores com foco no editor. Consumir uma vez antes do Monaco. Ignorar repetição, composição, seletores, pesquisa, diálogos, transições, substituição em curso e compilação. Oferecer ações acessíveis “Ir para definição” e “Voltar” sem exigir mouse. Desativar sem aba ou histórico válido. Preservar Ctrl+Shift+O, Ctrl+O, Ctrl+F/H, Ctrl+Shift+F/H, Ctrl+S, Ctrl+Shift+S e Ctrl+W.

Em grupos, expor seletor “Escopo da definição” junto à navegação. Opções e padrão do painel, distinguindo nomes repetidos pelo caminho relativo. Trocar escopo não troca a aba. Restaurar padrão ao abrir outro catálogo. Em 730 × 490 permitir quebra de linha ou menu compacto, mantendo o editor utilizável com pesquisa aberta.

Capturar C3 antes de mover o foco. Durante a resolução indicar andamento, permitir Escape e invalidar ao mover a seleção de origem, editar, trocar de aba, mudar escopo ou iniciar outro pedido. Nenhum símbolo ou destino gera aviso discreto. Resultado completo único vai direto ao nome. Nos demais casos válidos mostrar diálogo acessível, ordenado por projeto, arquivo, linha, coluna e espécie. Incluir nome, projeto, arquivo, tipo e linha, coluna nos empates. Renderizar texto sem HTML. Usar setas, Enter, clique, Escape e Cancelar. Devolver foco e preservar a visão no cancelamento. Seleção antiga não pode navegar.

Em `src/renderer/src/tab-session.ts:103`, open já seleciona ao terminar a leitura. Introduzir abertura condicionada específica para C4 com validação antes de registrar ou ativar a aba. Usar fila e catálogo existentes, sem capturar uma abertura manual concorrente. Conferir pedido, origem, seleção, escopo e instantâneo lógico do destino, inclusive aliases e aba aberta enquanto aguardava. Se a leitura mudou, abortar sem ativar e orientar nova consulta. Não afetar open da pesquisa ou explorador. Não deixar uma revisão nova invalidar a edição de um alias aberto.

Após nextTick conferir novamente C2, stamp da aba e identidade do modelo via `src/renderer/src/editor-models.ts:80`. Reaproveitar revealProcedure em `src/renderer/src/CodeViewer.vue:83`. Revalidar a declaração pelo nome e posição sem refazer a análise completa. Confirmar C3 só após sucesso. Se a revelação falhar, restaurar a origem quando ainda for a operação corrente, sem roubar o foco de uma ação posterior. Alt+Esquerda ativa a aba válida, aguarda a visão do modelo e restaura o instantâneo, sem mutar texto. Descartar assinaturas e pedidos ao desmontar.

## Tarefas

- [x] T01 Escrever testes com leitura atrasada, modelo recusado, origem editada, seleção antiga, troca de catálogo e retorno na mesma aba.
- [x] T02 Integrar C4, abertura condicionada e histórico. Preservar pesquisa, abas, salvar e compilação.
- [x] T03 Montar seletor, lista, atalhos e estados acessíveis. Ensaiar em Electron com a amostra de 05.

## Aceite

| Dado | Quando | Então | Verificação |
|---|---|---|---|
| Destino fechado único | F12 | Abrir apenas o destino e focar o identificador | Electron |
| Lista ou leitura em curso | Cancelar, editar ou trocar escopo | Zero salto antigo e histórico inalterado | Testes e Electron |
| Abertura manual concorrente | Terminar leitura antiga | Manter a escolha manual | Teste de sessão |
| A → B → C | Alt+Esquerda duas vezes | Recuperar as duas visões exatas | Electron |
| Compilação ou diálogo ativo | Pressionar F12 | Não abrir lista nem navegar | Electron |

Fechar T01–T03 com `npm run verify` e `npm start`, contando suíte, tipos, build e ensaio desktop. Repetir matriz em 05.
