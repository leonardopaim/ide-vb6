# 03 — Combos e lista rápida de procedimentos

## Objetivo e cobertura

Construir a barra controlada do contrato C3 e suas regras de apresentação. HU-1 a HU-3, FR-003, FR-004, FR-006, FR-007 e NFR-001. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 2 após 01. Pode avançar junto com 02 usando amostras C1–C4, sem importar código em desenvolvimento de 02.

Escrita exclusiva em `src/renderer/src/ProcedureBar.vue`, `src/renderer/src/procedure-presentation.ts` e `tests/procedure-presentation.test.ts` **(novos)**.

## Desenho e riscos

Seguir `src/renderer/src/TabBar.vue` para foco e estilos locais e `src/renderer/src/SearchPanel.vue:113` para abertura por método exposto. Usar dois controles com rótulos acessíveis Objeto e Procedimento. (Geral) primeiro, raiz depois, demais objetos por nome. (Declarações) primeiro em (Geral). No segundo combo ordenar por nome, depois espécie de acessor Get, Let, Set e posição. Exibir Total (Get), Total (Let) e Total (Set) separadamente. Desambiguar duplicatas restantes com número de linha. Mostrar evento como Click e expor o nome completo. Indicar Sem eventos implementados e desabilitar o segundo combo nesse caso.

Apenas ações do usuário emitem navegação. Ao mudar objeto, mostrar uma opção neutra para poder escolher inclusive o primeiro evento. Permitir confirmar novamente o item corrente para ir do corpo à declaração. Ao mudar o contexto do cursor, sincronizar ambos sem emitir novo salto. Não deixar o modo manual da aba anterior vazar.

A lista rápida oferece filtro literal parcial sem distinguir caixa sobre nome completo, nome do objeto, evento e espécie de procedimento. Preservar acentos. Vazio mostra todas as rotinas, em ordem alfabética com objeto, espécie e linha. Não incluir (Declarações) na lista rápida. Setas mudam o item destacado sem navegar, Enter confirma uma vez, Escape fecha sem salto e devolve o foco anterior. Indicar ausência de resultados, foco e item ativo. Renderizar nomes como texto. Troca de documento, versão ou bloqueio durante a lista cancela a escolha antiga.

## Tarefas

- [x] T01 Testar opções, ordenação, filtros, duplicatas, seleção neutra e estado sem eventos com catálogo de amostra.
- [x] T02 Construir os dois combos e o fluxo de escolha manual e sincronização externa.
- [x] T03 Implementar openQuickList, filtro, teclado, cancelamento, foco e emissão de destino tipado.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Mesmo nome em Get, Let, Set e duas rotinas condicionais | Abrir lista | Todas distinguíveis sem perder IDs | Teste de apresentação |
| Objeto sem eventos | Escolher objeto | Nenhum salto, segundo combo indisponível com indicação | Ensaio do componente |
| Objeto cmdSalvar ativo | Digitar total na lista rápida | Encontrar os dois acessores gerais da amostra | Teste de filtro |
| Lista aberta | Usar setas e Escape, depois repetir com Enter | Zero comandos no cancelamento e um na confirmação | Ensaio em 04 e 05 |

## Encerramento

T01–T03 exigem npm test e npm run typecheck. Encerrar a etapa 2 sobre 02 e 03 com esses comandos e npm run build. O orquestrador deve conferir a compatibilidade do catálogo e da apresentação. A montagem na janela e o ensaio final pertencem a 04 e 05.
