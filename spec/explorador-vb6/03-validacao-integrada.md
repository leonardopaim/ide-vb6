# 03 — Validação integrada

## Objetivo

Validar o leitor e o aplicativo como um único fluxo e documentar o uso local.

## Cobre

FR-001 a FR-004, NFR-001 a NFR-003, CS-1 e CS-2 — ver [README](README.md).

## Execução e liberação

Etapa 3, depende de 01 e 02. Escrita exclusiva no `README.md` raiz **(novo)** e nas evidências do painel da feature. Use arquivos de exemplo descartáveis para alteração de cenário. A etapa exige a verificação automatizada e a verificação desktop abaixo.

## Tarefas

- [x] T01 Registrar instalação, execução, comandos de teste e compatibilidade no README. Rodar `npm test`, `npm run typecheck` e `npm run build`, além de inspecionar as restrições do IPC.
- [x] T02 Executar o roteiro desktop com um grupo de exemplo, verificar os bytes antes e depois e registrar os resultados no painel.

## Critérios de aceite

| # | Dado | Quando | Então | Como verificar |
| --- | --- | --- | --- | --- |
| CA-1 | Dependências instaladas | Os comandos documentados são executados | Testes, tipos e build passam | `npm test`, `npm run typecheck`, `npm run build` |
| CA-2 | Um grupo de exemplo com dois projetos, um caminho ausente e código acentuado | O grupo é aberto, o componente é selecionado e o usuário tenta editar | A interface identifica o projeto inicial, sinaliza o caminho ausente e mostra código em modo de leitura | Roteiro desktop |
| CA-3 | O componente consultado | Os bytes são conferidos após o roteiro | O conteúdo original é preservado | Comparação de hashes |

## Roteiro desktop

1. Iniciar o build local com `npm start` e abrir um grupo com dois projetos válidos e um ausente.
2. Conferir nome do grupo, projeto inicial, itens da árvore e aviso de caminho ausente.
3. Selecionar um componente com acentos, conferir números de linha e testar a restrição de edição.
4. Abrir e cancelar o seletor. Conferir que o grupo continua ativo.
5. Conferir o hash do componente antes e depois das operações.

Publicação, homologação de compilação VB6 e testes HTTP de serviço ficam fora desta etapa. O runtime aplicável é o Electron local.

A execução automatizada usa a janela compilada e injeta os resultados do seletor nativo para exercitar abertura e cancelamento. O roteiro manual cobre também a interação direta com o seletor do Windows.
