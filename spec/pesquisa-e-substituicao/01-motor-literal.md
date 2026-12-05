# 01 — Contratos e motor de busca literal

## Objetivo e cobertura

Definir C1–C5 e testar a correspondência e o plano de edição sem I/O. HU-1, HU-3, FR-003, FR-006, NFR-002. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 1, independente. Sem ambiente exclusivo.

Escrita exclusiva em `src/shared/search.ts`, `src/renderer/src/search-engine.ts` e `tests/search-engine.test.ts` **(novos)**.

## Desenho e riscos

Usar a representação LF de `src/renderer/src/document-state.ts:76` e os tipos de `src/shared/workspace.ts:29`. Definir os tipos de C1–C5, incluindo alvos e prévia, sem tornar obrigatória a nova API no preload antes de 02. Congelar assinaturas de eventos, retorno das edições e estruturas de erro para as duas frentes da etapa 2.

Implementar C1 e C2 sem dependência de Vue, Electron ou DOM. Escapar metacaracteres caso se use uma expressão interna. Não converter o texto inteiro para minúsculas antes de calcular posições. Contar CRLF como uma quebra após normalizar. Computar linhas em passagem progressiva. Gerar trecho da linha com até 80 caracteres de contexto de cada lado, sem cortar pares substitutos. Validar limites, duplicatas, sobreposição e texto original antes de montar a prévia. Nunca processar novamente o texto inserido.

## Tarefas

- [x] T01 Escrever casos de busca, limites Unicode, offsets, invalidação e reposição literal no padrão node:test de `tests/document-state.test.ts`.
- [x] T02 Definir tipos e implementar validação, normalização e findMatches.
- [x] T03 Implementar planEdits e provar que o plano não altera o texto de entrada.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| `Preço PREÇO Preco meuPreço Preço_2` | Buscar preço como palavra inteira | 2 acertos sem distinguir caixa e 0 distinguindo | Teste de filtros |
| `😀x x` na segunda linha | Buscar x | Linha 2, colunas 3 e 5, com dois destaques corretos | Teste de posições |
| `aaa` e termo aa | Repor por `$1` ou vazio | Um acerto, resultado `$1a` ou `a` | Teste de plano |
| Espaços, ponto, colchetes ou barra invertida | Buscar literalmente | Sem interpretação especial, vazio e multilinha rejeitados | Teste negativo |
| Alvos duplicados, divergentes ou sobrepostos | Planejar edição | Recusa integral sem alterar o texto | Teste de validação |

## Encerramento

T01–T03 exigem npm test e npm run typecheck na raiz. Publicar as assinaturas finais no histórico. Deixar leitura, componentes e ensaio real para 02–05.
