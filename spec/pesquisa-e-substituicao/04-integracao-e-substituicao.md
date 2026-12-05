# 04 — Integração, navegação e substituição nas abas

## Objetivo e cobertura

Unir C1–C5 à janela com foco correto, revalidação e histórico por modelo. HU-1 a HU-3, FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, NFR-001, NFR-002 e NFR-003. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 3 após 01, 02 e 03. Reservar build, janela Electron e amostras descartáveis.

Escrita exclusiva em `src/renderer/src/App.vue`, `src/renderer/src/CodeViewer.vue`, `src/renderer/src/editor-models.ts`, `src/renderer/src/style.css`, `src/renderer/src/search-controller.ts` **(novo)** e `tests/search-controller.test.ts` **(novo)**.

## Desenho e riscos

### Consulta

Montar o painel em App.vue e estender onShortcut em `src/renderer/src/App.vue:240` e os comandos visíveis. Ctrl+Shift+F foca a pesquisa e Ctrl+Shift+H abre a reposição. Usar a seleção de uma linha como termo quando disponível. Preservar os atalhos locais e a última consulta ao recolher o painel no mesmo catálogo.

Percorrer os arquivos no escopo de C1. Resolver primeiro IDs conhecidos pelas abas, inclusive se o disco não estiver acessível. Para outros IDs usar C3 e, antes de pesquisar, verificar também a aba com a mesma chave, mesmo que aberta por outro projeto. Deduplicar dentro do escopo, preservando o caminho do projeto filtrado. Normalizar e buscar pelo motor de 01. Processar sequencialmente, devolver controle à janela entre arquivos e ignorar respostas de execuções substituídas. Marcar como parcial leituras com falha e escopos com projetos indisponíveis indicados em Workspace.issues. Permitir atualizar a consulta. Ao abrir outro catálogo com sucesso, limpar resultados, prévias e conteúdo retido. Cancelar o seletor mantém a sessão.

### Navegação

Reutilizar `src/renderer/src/tab-session.ts:104`. Conferir execução e chave, versão e texto de C4 antes de selecionar, inclusive depois de cada espera. Se a origem fechada divergir, manter o arquivo intacto, indicar resultado desatualizado e oferecer atualizar. Após a sincronização do modelo em `src/renderer/src/CodeViewer.vue:76`, converter offsets com getPositionAt, selecionar, centralizar e focar. Nunca substituir o modelo de uma aba já aberta para navegar. Uma busca nova ou um clique mais recente invalida a navegação anterior.

### Aplicação

Usar apenas os alvos da prévia confirmada. Prevenir confirmação duplicada, troca de catálogo, saída, fechamento, reinterpretação e salvamento concorrente durante a preparação e a aplicação. Reutilizar a proteção de transições de App.vue, inclusive a resposta negativa ao token de saída. Liberar em finally. Não bloquear edição durante uma simples consulta.

Abrir os destinos fechados pela sessão após a confirmação. Aguardar o Monaco, conferir todos os modelos, gerações, conteúdo e intervalos antes da primeira mutação. Se houver divergência ou falha, não aplicar edições. Remover somente abas limpas criadas pela preparação abortada e restaurar a ativa original. Aplicar de forma síncrona sem await entre modelos. Em erro inesperado no meio, informar exatamente os arquivos alterados e os pendentes, manter rascunhos recuperáveis e invalidar a prévia.

Em editor-models.ts expor acesso controlado por chave e geração. Usar pushStackElement e pushEditOperations por modelo para um único desfazer, mesmo nas abas inativas. Manter o evento de `src/renderer/src/App.vue:221` e DocumentState.applyChanges como caminho de atualização. Não usar setValue, escrever no disco ou chamar saveTabs. Invalidar a lista após aplicar e oferecer nova busca explícita. Corrigir incompatibilidades de codificação pelo fluxo de salvamento existente.

## Tarefas

- [x] T01 Testar o controlador com leituras e modelos controlados, atrasos, aliases, mudança de versão, cancelamento e abortos antes da edição.
- [x] T02 Integrar escopo, painel, atalhos, varredura e navegação no Monaco.
- [x] T03 Integrar prévia, revalidação e substituição por modelo. Ensaiar a janela compilada com os casos de 02 e 03.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Rascunho e alias em projeto diferente | Filtrar pelo segundo projeto | O texto da aba prevalece uma única vez | Teste e Electron |
| Resposta atrasada | Cancelar, trocar catálogo ou pesquisar outro termo | Nenhum resultado antigo reaparece | Promessas controladas |
| Dois acertos na linha | Clicar no segundo e usar Enter no primeiro | Texto exato selecionado, mesma aba e foco no editor | Electron |
| Último destino mudou após a prévia | Confirmar tudo | Zero edições em todos os alvos e aviso de atualização | Teste e Electron |
| Duas abas com histórico e um arquivo fechado | Substituir, desfazer e refazer | Uma operação por arquivo, rascunhos anteriores recuperáveis e disco intacto | Electron e comparação de bytes |

## Encerramento

T01–T03 exigem npm test, npm run typecheck, npm run build e npm start com roteiro de navegação, prévia cancelada, troca individual, lote abortado e lote completo. Repetir a matriz da 05 sobre o conjunto estável.
