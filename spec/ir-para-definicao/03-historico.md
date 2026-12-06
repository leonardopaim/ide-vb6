# 03 — Histórico de retorno

## Objetivo e liberação

HU-3, FR-005, FR-006, NFR-001 e NFR-002 do [painel](README.md). Etapa 2, depende diretamente de 01 e pode correr em paralelo com 02. Escrita exclusiva em `src/renderer/src/definition-history.ts` **(novo)** e `tests/definition-history.test.ts` **(novo)**. Sem janela ou saída de build compartilhada.

## Desenho

Usar C3. O editor já salva a visão por modelo em `src/renderer/src/editor-models.ts:49` e restaura na linha 76. Isso não representa uma pilha de saltos, em especial dentro da mesma aba. Manter até 50 pontos de origem em memória por catálogo, em ordem de retorno. Nunca guardar o texto do documento, instâncias de editor ou modelos. Usar instantâneo independente da visão, com seleções e rolagem.

Só registrar a origem depois de revelar um destino diferente com sucesso. Não registrar movimento do mouse, pesquisa, troca manual de aba, lista local, salto ao próprio identificador sem deslocamento, retorno, erro ou cancelamento. Descartar a entrada mais antiga ao exceder o limite.

Validar chave, geração e versão. Descartar origens fechadas, reinterpretadas ou editadas e procurar a próxima válida, sem reabrir arquivos nem restaurar coordenadas vencidas. Uma gravação sem edição adicional preserva a origem. Trocar de catálogo e desmontar limpam tudo. Se o editor estiver temporariamente bloqueado, manter a pilha. Retirar o ponto válido somente após restauração bem-sucedida. Não perder o ponto se o modelo ainda não estiver anexado.

## Tarefas

- [x] T01 Escrever testes de ordem, limite, mesma aba, invalidação e restauração recusada.
- [x] T02 Implementar a pilha e as operações de C3 sem depender do DOM.
- [x] T03 Exercitar fechamento, reabertura com a mesma chave, edição, salvamento e reset com abas de teste.

## Aceite e verificação

| Dado | Quando | Então | Prova |
|---|---|---|---|
| A → B → C | Voltar duas vezes | Restaurar B e A em ordem, sem alternar indefinidamente | Teste unitário |
| B fechada, A válida | Voltar de C | Restaurar A sem reabrir B | Teste com sessão |
| 51 pontos válidos | Consumir a pilha | Retornar aos 50 mais recentes, depois indicar histórico vazio | Teste unitário |
| Ponto atual temporariamente indisponível | Recusar e tentar novamente | Preservar a entrada até a confirmação | Teste unitário |

Executar `node --test tests/definition-history.test.ts` e `npm run typecheck`. A etapa fecha com a suíte, tipos e build integrados de 02 e 03. Em 05 conferir a seleção e a rolagem reais.
