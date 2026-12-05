# 02 — Leitura de pesquisa sem efeito sobre o salvamento

## Objetivo e cobertura

Fornecer C3 para consultar um componente autorizado sem criar uma revisão editável. HU-1, FR-001, FR-002, NFR-001, NFR-002. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 2 após 01, em paralelo com 03. Reservar diretório temporário próprio.

Escrita exclusiva em `src/main/source-store.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/shared/workspace.ts` e `tests/source-store.test.ts`.

## Desenho e riscos

A leitura atual em `src/main/source-store.ts:55` substitui a revisão do ID. Extrair a parte comum de inspeção estável, decodificação e chave canônica para `SourceStore.inspectSource` **(novo)** e read. Compartilhar a serialização por destino e a mesma tabela de chaves. Somente read concede revisão. Não guardar cópia editável dos arquivos consultados.

Em `src/main/index.ts:18` usar authorize, validar tipo, catálogo ativo e ID em sources, capturar a instância de store e rejeitar retorno após troca. Reusar formatos de `src/main/source-format.ts`, inclusive Windows-1252 em ambiguidade. Tratar falhas por arquivo sem expor conteúdo. Ligar C3 no preload em `src/preload/index.ts:4` e na interface em `src/shared/workspace.ts:68`. A escolha de rascunhos é de 04.

## Tarefas

- [x] T01 Criar testes com diretórios descartáveis para leitura, revisão anterior, alias, conflitos e revogação.
- [x] T02 Compartilhar inspeção e identidade sem mudar as garantias do fluxo editável.
- [x] T03 Ligar API, preload e handler autorizado. Conferir as duas pontas, sem expor acesso por caminho.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Aba aberta e alias no grupo | Inspecionar os dois IDs e salvar a revisão inicial | Chave única, gravação válida e nenhuma revisão concedida pela inspeção | Testes de armazenamento |
| Fonte alterado externamente | Inspecionar e depois salvar a revisão antiga | Conflito preservado | Teste de regressão |
| ID inventado, caminho, frame indevido ou catálogo anterior | Invocar C3 | Acesso recusado ou retorno descartado | Inspeção do handler e ensaio IPC em 05 |
| Arquivo ilegível ou ausente | Consultar e seguir para outro ID | Erro isolado e próximo arquivo acessível | Testes de leitura |

## Encerramento

Para T01–T03 rodar npm test e npm run typecheck. Encerrar 02 e 03 juntas com os dois comandos e npm run build na raiz. Conferir compatibilidade de SearchSource com os tipos de 01. Reservar Electron para 04 e 05.
