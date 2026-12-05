# 02 — Explorador desktop

## Objetivo

Entregar o fluxo de seleção de projeto, navegação e leitura na janela do Electron.

## Cobre

FR-001 a FR-004, NFR-001, NFR-002 e HU-1 a HU-3 — ver [README](README.md).

## Execução e liberação

Etapa 2, depende de 01. Escrita exclusiva em `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/`, `tsconfig.json` e `electron.vite.config.ts`, todos **(novos)**. O encerramento exige `npm run typecheck` e `npm run build` aprovados.

## Desenho

- O processo principal abre um seletor nativo para `.vbp` e `.vbg`, valida o remetente IPC e autoriza apenas IDs do catálogo em uso.
- O preload publica as duas operações definidas em `WorkspaceApi`. O renderer não recebe uma operação genérica de acesso ao disco.
- A interface Vue apresenta estado vazio, árvore de projetos e componentes, avisos e um editor Monaco somente leitura.

## Tarefas

- [x] T01 Configurar Electron e Vite, compilar o processo principal e o preload e integrar as operações do catálogo por IPC.
- [x] T02 Implementar a seleção e a árvore em Vue e a visualização no Monaco.
- [x] T03 Rodar `npm run typecheck` e `npm run build` no conjunto.

## Critérios de aceite

| # | Dado | Quando | Então | Como verificar |
| --- | --- | --- | --- | --- |
| CA-1 | A janela inicial | O usuário abre o seletor e escolhe um projeto | A árvore do projeto fica disponível | Roteiro de 03 |
| CA-2 | Uma árvore com componentes | O usuário seleciona um módulo | O editor exibe código e números de linha em modo de leitura | Roteiro de 03 |
| CA-3 | Um componente fora do catálogo ativo | O renderer solicita seu ID | O processo principal rejeita a solicitação | Inspeção de IPC em 03 |

## Pontos de atenção

O seletor e o editor devem apresentar erros distintos. Cancelar a abertura mantém o projeto ativo.
