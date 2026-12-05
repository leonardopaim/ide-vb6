# 03 — Painel de pesquisa, resultados e prévia

## Objetivo e cobertura

Entregar a interface controlada de C4 e C5. HU-1 a HU-3, FR-001, FR-003, FR-004, FR-005, FR-006, FR-008, NFR-003. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 2 após 01, em paralelo com 02. Sem escrita na janela ou na saída de build.

Escrita exclusiva em `src/renderer/src/SearchPanel.vue`, `src/renderer/src/search-presentation.ts` e `tests/search-presentation.test.ts` **(novos)**.

## Desenho e riscos

Adotar o padrão de props, eventos e estilos locais de `src/renderer/src/TabBar.vue:1`. Painel inferior recolhível, campos rotulados, escopo por índice com caminho para projetos homônimos, opções, progresso e botões Pesquisar, Cancelar pesquisa e Fechar. Separar o modo de substituição. Mostre o termo literal, inclusive espaços, e sinalize explicitamente exclusão quando a reposição estiver vazia.

Exibir caminho, linha, coluna e trecho por ocorrência. Realçar via nós de texto escapados, sem v-html. Paginar em blocos de até 100 ocorrências, repetir o cabeçalho do arquivo na continuação e manter totais completos. Suportar Tab, Enter e foco visível. Anunciar contagens e falhas sem tomar o foco. Separar nenhum resultado de busca parcial.

Preparar a prévia individual ou global com totais, antes/depois e botões Confirmar e Cancelar. Foco inicial em Cancelar, Escape cancela. Mostrar que as mudanças ficam nas abas. Emitir intenções tipadas e nunca acessar o disco. Janela, atalhos e editor são de 04.

## Tarefas

- [x] T01 Escrever testes de agrupamento, paginação, destaques, alvos e habilitação dos comandos.
- [x] T02 Implementar apresentação e painel com os estados de C4.
- [x] T03 Implementar prévia, teclado e eventos C5 com bloqueio de confirmação duplicada.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Dois arquivos de mesmo nome e 101 acertos | Paginar | Caminhos distintos, 100 + 1 e total global preservado | Testes de apresentação |
| Trecho com marcação HTML | Renderizar | Texto literal com apenas a ocorrência realçada | Inspeção e Electron em 04 |
| Consulta parcial ou cancelada | Tentar substituir todos | Ação desabilitada e motivo visível | Testes de estados |
| Reposição vazia | Abrir prévia e pressionar Escape | Exclusão indicada, zero eventos de aplicação | Roteiro em 04 |

## Encerramento

T01–T03 exigem npm test e npm run typecheck, incluindo o componente mesmo antes de ser montado. Etapa 2 reúne 02 e 03 com esses comandos e npm run build. Conferir o painel montado em 04 e repetir no QA.
