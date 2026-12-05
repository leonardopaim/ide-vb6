# 01 — Identidade dos arquivos e sessão de abas

## Objetivo e cobertura

Manter um rascunho por destino no catálogo ativo. Cobre HU-1, FR-001, FR-002, NFR-001 e NFR-002 do [README](README.md).

## Execução e liberação

Etapa 1, sem dependências. Escrita exclusiva em `src/shared/workspace.ts`, `src/main/source-store.ts`, `tests/source-store.test.ts`, `tests/document-state.test.ts`, `src/renderer/src/tab-session.ts` **(novo)** e `tests/tab-session.test.ts` **(novo)**. Reservar diretórios descartáveis para testes de caminhos. O orquestrador responde pelos contratos e pelo vínculo com o catálogo.

## Contexto e desenho

- Hoje `src/main/source-store.ts:70` emite nova revisão a cada leitura e `src/main/index.ts:43` associa cada declaração ao seu ID. Uma segunda leitura do mesmo ID pode invalidar a revisão de um rascunho ainda aberto.
- Incluir a chave definida no README na resposta de leitura. Criar a chave a partir do destino canônico conferido pelo armazenamento e conservá-la durante a vida do catálogo, inclusive após substituição atômica. Não usar o identificador físico do arquivo como única chave, pois ele pode mudar ao salvar. Manter a proteção de aliases por identidade física na escrita.
- Uma sessão guarda abas em ordem de abertura, chave ativa e correspondência dos IDs já vistos. Ativar um ID conhecido dispensa leitura. Se outro ID resolver para uma aba existente, associá-lo à mesma aba sem substituir seu rascunho, ID de escrita ou revisão. Limpar todos os vínculos ao fechar.
- Serializar aberturas ou compartilhar leituras em curso para o mesmo ID. Preservar a ordem das solicitações e o foco da última seleção válida. Descartar retornos de catálogo encerrado. Falha de leitura mantém a aba anterior utilizável.
- Fechar a aba ativa seleciona a da direita ou, na ausência dela, a da esquerda. Fechar uma inativa mantém o foco atual. A última fechada deixa o explorador disponível. A sessão oferece operações explícitas para trocar um documento reaberto com sucesso e para limpar o catálogo.

## Tarefas

- [x] T01 Testar destino compartilhado por dois projetos, homônimos, duplo clique, falhas, retorno tardio e seleção após fechamento.
- [x] T02 Implementar a chave no armazenamento e no contrato compartilhado. Atualizar as amostras de SourceDocument e conferir a passagem pelo preload.
- [x] T03 Implementar a sessão sem dependência do DOM e validar o ciclo de vida, inclusive releitura após fechar.

## Aceite

| Dado | Quando | Então | Como verificar |
| --- | --- | --- | --- |
| A alterado e outro ID para o mesmo destino | Abrir o segundo ID e salvar | Uma aba mantém o texto e a revisão de A continua válida | Testes de sessão e armazenamento |
| Dois arquivos de mesmo nome em diretórios diferentes | Abrir ambos | Duas chaves e estados independentes | `npm test` |
| Abertura duplicada ou resposta antiga | O catálogo muda ou a leitura termina | Nenhuma aba duplicada ou antiga reaparece | Testes com promessas controladas |
| Três abas | Fechar a inativa, a ativa e a restante | Foco previsível e sessão vazia ao final | `npm test` |

Encerrar T01–T03 com `npm test` e `npm run typecheck`. A etapa 2 consome os contratos estabilizados. O QA final repete os casos com um grupo real descartável.
