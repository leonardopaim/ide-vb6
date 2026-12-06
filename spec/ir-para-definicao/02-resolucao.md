# 02 — Resolução por projeto e visibilidade

## Objetivo e liberação

HU-1 e HU-2, FR-001 a FR-004, FR-006 e NFR-001 a NFR-003 do [painel](README.md). Etapa 2 após 01, paralela a 03. Reservar `src/renderer/src/definition-resolver.ts` e `tests/definition-resolver.test.ts` **(novos)**. Sem alterações no main, preload, sessão ou janela.

## Desenho

Consumir C1 e produzir C2 em resolveDefinitions com dependências injetadas para catálogo, abas, inspeção, cancelamento e contagem de análises. Seguir o controle de execução de `src/renderer/src/search-controller.ts:30`, a normalização de `src/renderer/src/search-engine.ts` e inspectSource de `src/shared/workspace.ts:76`. A inspeção é por ID, sem conceder revisão de gravação conforme `src/main/source-store.ts:65`.

1. Delimitar projetos antes de ler. Ativo usa o ID original de OpenTab.file no catálogo, inclusive se a aba acumulou aliases. Uma seleção explícita de outro projeto exclui declarações exclusivas da origem. A origem ainda fornece o token. Não usar projeto inicial como substituto. Índice inválido cancela.
2. Para ID conhecido de aba aberta usar seu texto lógico e stamp. Nos demais, inspecionar pelo ID e reconciliar documentKey com abas antes de usar o texto do disco. Não perder o rascunho nem a reinterpretação. Agrupar por chave e posição, espécie e contêiner, conservando todos os projetos do mesmo resultado. Caminhos e nomes iguais em documentos distintos permanecem separados.
3. Para nome simples dentro da própria rotina, parâmetro ou local válido oculta declaração mais ampla. Em seguida considerar declarações do componente atual antes de globais. Em cada nível manter todos os empates. Private só no componente de origem, Friend só no mesmo projeto. Outros projetos entram apenas se selecionados e para símbolos públicos. Respeitar visibilidade implícita VB6 por espécie, inclusive Dim de módulo privado e Const de módulo privada. Não tratar um campo de Type como variável global.
4. Para Me restringir ao componente atual. Para módulo, tipo ou enum conhecido restringir ao contêiner correspondente. Resolver qualificação por variável somente se o tipo declarado for inequívoco. Qualificador desconhecido não permite salto automático por mera coincidência. Sem inferência dinâmica, cadeias complexas ou COM. Preservar Get/Let/Set como candidatos distintos, sem adivinhar a operação. Não escolher o primeiro homônimo.
5. Consultar sob demanda, ceder ao loop entre arquivos e revalidar pedido e origem. Reter instantâneos somente até escolha ou cancelamento. Falha de leitura deixa resultado parcial com aviso e opção de escolha explícita mesmo com um candidato. Sem candidatos e com falhas, comunicar busca incompleta. Não divulgar o texto nas mensagens.

## Tarefas

- [x] T01 Testar os quatro escopos de 05, visibilidade, aliases, sombras, arquivos ausentes e cancelamento com leitor controlado.
- [x] T02 Implementar coleta, normalização, análise por documento e filtragem de candidatos.
- [x] T03 Testar contadores de CS-4 e corridas após edição, substituição, reinterpretação e troca de catálogo.

## Aceite

| Dado | Quando | Então | Prova |
|---|---|---|---|
| Aba A, projeto B selecionado | F12 | Inspecionar apenas B, sem Private de B | Leitor espião |
| Mesmo arquivo por dois IDs e edição não salva | Buscar em todos | Analisar uma vez e preservar os dois projetos no resultado atualizado | Teste de aliases |
| Mesmo nome em duas funções e no módulo | Consultar local | Retornar somente o escopo aplicável | Testes de resolução |
| Uma leitura falha ou chega atrasada | Resolver | Parcial explícito ou cancelado, sem salto automático | Promessas controladas |

Rodar `node --test tests/definition-resolver.test.ts` e `npm run typecheck`. Fechar a etapa 2 com `npm run verify` sobre 02 e 03 integradas. Em 05 repetir CS-2 e CS-4.
