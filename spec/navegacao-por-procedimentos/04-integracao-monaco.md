# 04 — Integração com as abas e o Monaco

## Objetivo e cobertura

Conectar C1–C4 à aba ativa e garantir que a navegação nunca edite código nem use posições vencidas. HU-1 a HU-3, FR-004, FR-005, FR-006, FR-007, NFR-001, NFR-002 e NFR-003. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 3 após 01, 02 e 03. Reservar saída de build, janela Electron e amostras temporárias.

Escrita exclusiva em `src/renderer/src/App.vue`, `src/renderer/src/CodeViewer.vue`, `src/renderer/src/style.css`, `src/renderer/src/procedure-controller.ts` **(novo)** e `tests/procedure-controller.test.ts` **(novo)**.

## Desenho e riscos

### Ciclo de vida

Montar ProcedureBar entre o cabeçalho em `src/renderer/src/App.vue:411` e o editor, sem remontar CodeViewer nem deslocar a barra de abas. Respeitar estados de diálogo e bloqueio. Usar a chave, geração e document.editVersion da aba ativa conforme `src/renderer/src/App.vue:81`. Criar o índice ao ativar, reaproveitá-lo enquanto o stamp coincidir e invalidá-lo imediatamente ao editar. Guardar no máximo um índice por aba aberta. Cancelar tarefas da aba anterior ao alternar. Descartar entradas ao fechar, reinterpretar ou trocar catálogo, inclusive se um arquivo de mesmo nome for reaberto.

Agrupar edições por 150 ms após a última alteração. Atualizar a partir de DocumentState.text, inclusive após substituição, desfazer e refazer. Se o usuário pedir Ctrl+Shift+O nesse intervalo, concluir a atualização para a versão corrente antes de abrir. Não restaurar uma escolha invalidada. Atualizar abas inativas sob demanda ao reativar. Uma edição durante salvamento continua pertencendo ao rascunho.

### Cursor e salto

Em `src/renderer/src/CodeViewer.vue:54`, após syncModels e a restauração de visão em `src/renderer/src/editor-models.ts:73`, publicar a posição atual. Inscrever onDidChangeCursorPosition uma vez e liberar na desmontagem. Ignorar eventos intermediários de setModel, modelos desacoplados e callbacks vencidos. Calcular o contexto da última posição também quando a análise terminar sem novo evento de cursor.

Conferir stamp na emissão, na resolução do alvo e após qualquer nextTick. Verificar lookup em `src/renderer/src/editor-models.ts:80` e identidade com viewer.getModel(). Validar linha e coluna. Usar setPosition, revealLineInCenterIfOutsideViewport e focus. Não chamar setValue, pushEditOperations, readSource, saveSource ou alterar a seleção por simples sincronização. Se a posição é antiga, descartar o comando e atualizar a barra.

### Atalhos

Tratar Ctrl+Shift+O na captura em `src/renderer/src/App.vue:278` antes de Ctrl+O. Ignorar repetição. Evitar duplo tratamento pelo Monaco. Não interceptar texto de pesquisa, seletores nem diálogos ativos. Preservar Ctrl+F, Ctrl+H, Ctrl+Shift+F, Ctrl+Shift+H, Ctrl+O, Ctrl+S, Ctrl+Shift+S e Ctrl+W. Uma navegação da pesquisa deve atualizar os combos sem colapsar a seleção encontrada.

## Tarefas

- [x] T01 Escrever testes com relógio controlado e adaptador de editor para cache, debounce, eventos antigos, trocas e comandos sem efeito.
- [x] T02 Integrar o controlador, emissão de posição e salto validado, incluindo ativação, reinterpretação e descarte.
- [x] T03 Montar a barra e o atalho, proteger foco e validar a janela compilada com a amostra de 05.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Duas abas com rotinas homônimas e linhas distintas | Alternar dez vezes e disparar evento antigo | Cada barra segue seu modelo e o evento antigo não move a seleção | Testes e Electron |
| Rotina renomeada sem salvar | Abrir lista durante a espera, desfazer e refazer | Somente a versão atual é navegável a cada passo | Relógio controlado e janela |
| Pesquisa global seleciona ocorrência no corpo | Receber posição do Monaco | Combo reflete a rotina, texto encontrado permanece selecionado | Electron |
| Lista aberta e alvo alterado ou aba fechada | Confirmar o antigo ID | Nenhum salto ou escrita e lista antiga descartada | Teste negativo |
| Janela sem aba ou com diálogo de saída | Acionar atalho | Nenhum painel sobreposto ou abertura de projeto | Electron |

## Encerramento

Encerrar T01–T03 com npm test, npm run typecheck, npm run build e npm start. Na janela conferir controles sem eventos, distinção Get/Let, salto pelo teclado, foco, cancelamento, pesquisa e restauração das abas. Repetir a matriz completa em 05.
