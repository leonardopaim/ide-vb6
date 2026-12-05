# 01 — Leitura de projetos

## Objetivo

Produzir um catálogo verificável de projetos VB6 e fornecer o conteúdo textual dos componentes.

## Cobre

FR-001, FR-002, FR-004, NFR-001, NFR-003, HU-1, HU-2 e HU-3 — ver [README](README.md).

## Execução e liberação

Etapa 1, sem dependências. Escrita exclusiva em `src/main/vb6-project.ts` **(novo)**, `src/shared/workspace.ts` **(novo)** e `tests/vb6-project.test.ts`. O encerramento exige `npm test` aprovado.

## Desenho

- `openWorkspace(path: string): Promise<Workspace>` interpreta `.vbp` e `.vbg`. Resolve caminhos nos manifestos a partir de seus diretórios e deduplica membros do grupo. Retorna erros individuais em `issues` e rejeita manifestos inválidos.
- `readVbText(path: string): Promise<VbText>` lê texto e devolve a codificação identificada. Nenhuma gravação é feita pelo leitor.
- Use o contrato compartilhado do [README](README.md). Os componentes recebem identificadores opacos para a seleção ativa.

## Tarefas

- [x] T01 Executar os testes antes de criar o leitor, incluindo Windows-1252, caminhos relativos, membro ausente e manifesto inválido.
- [x] T02 Implementar tipos e leitor. Rodar `npm test` como teste de encerramento.

## Critérios de aceite

| # | Dado | Quando | Então | Como verificar |
| --- | --- | --- | --- | --- |
| CA-1 | Um projeto com formulários, módulos, classes e controles | O leitor carrega o manifesto | Os componentes ficam no catálogo com seus tipos | `npm test` |
| CA-2 | Um grupo com membro duplicado e outro ausente | O leitor carrega o grupo | Há uma única entrada por projeto, com marcação de inicialização e diagnóstico | `npm test` |
| CA-3 | Um módulo Windows-1252 com CRLF | O leitor carrega o código | O texto contém os caracteres esperados e os bytes originais são preservados | `npm test` |
| CA-4 | Um arquivo com extensão `.vbp` e conteúdo incompatível | O leitor tenta abrir | Há um erro de manifesto inválido | `npm test` |

## Pontos de atenção

Arquivos legados sem BOM podem ser ambíguos. A detecção é limitada ao critério de NFR-003.
