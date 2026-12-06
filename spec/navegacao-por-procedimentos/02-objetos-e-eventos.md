# 02 — Objetos, eventos e contexto do cursor

## Objetivo e cobertura

Montar C2 sobre C1, preservando acesso a todas as rotinas. HU-1, HU-2, FR-002, FR-003, FR-005 e NFR-003. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 2 após 01, em paralelo com 03. Sem build ou janela próprios na raiz.

Escrita exclusiva em `src/renderer/src/procedure-index.ts` e `tests/procedure-index.test.ts` **(novos)**.

## Desenho e riscos

Consumir o scanner de 01 e SourceKind de `src/shared/workspace.ts:3`. Seguir o padrão de função pura dos testes em `tests/search-engine.test.ts`. Manter o catálogo interno por aba.

| Componente | Objeto principal e vínculo |
| --- | --- |
| .bas | (Geral), sem criar um objeto com o nome do módulo |
| .cls | Class para Class_Initialize e Class_Terminate, com variáveis WithEvents se presentes |
| .frm | Form ou MDIForm pelo tipo do bloco raiz, com prefixo correspondente |
| .ctl | UserControl para UserControl_... |
| .dsr | Usar raiz identificável e seu nome de instância quando reconhecíveis. Se o formato não permitir inferência confiável, preservar as rotinas em (Geral) |

Para formulário e controle, usar o prefixo VB6 do objeto raiz mesmo quando o nome de instância for diferente. Mostrar o nome de instância como detalhe quando conhecido. Indexar nomes de instância de controles e menus de blocos Begin tipo nome, inclusive dentro de contêineres. Ignorar blocos BeginProperty. Unificar nomes de arrays independentemente de Index e de caixa. Ler WithEvents apenas entre declarações de módulo, inclusive com modificadores e continuação.

Associar somente Sub com prefixo conhecido seguido de sublinhado e sufixo não vazio. Usar o prefixo completo mais longo, sem distinguir caixa. Não dividir simplesmente no primeiro sublinhado. Manter grafia original, nome completo e linha disponíveis. Em colisão sem solução ou ausência de objeto, manter a entrada em (Geral). Não duplicar uma rotina em dois objetos. A inferência não confirma se a biblioteca expõe o evento.

Usar intervalos físicos ordenados e busca binária para contextAt. Dentro da assinatura, corpo e terminador devolver a mesma rotina. Em metadados, espaços entre rotinas e declarações devolver (Geral)/(Declarações). O cursor principal prevalece em multisseleção.

## Tarefas

- [x] T01 Escrever testes de matriz por extensão, controles, arrays, WithEvents, prefixos sobrepostos e intervalos.
- [x] T02 Implementar buildProcedureIndex e conferir as 8 rotinas da amostra de 05, inclusive os objetos sem eventos.
- [x] T03 Implementar contextAt com limites de linha e coluna. Demonstrar que movimentar o cursor não chama o scanner.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Dois controles txtItem com Index distintos e um menu sem evento | Montar catálogo | Um txtItem e um menu selecionável sem rotina | Teste de designer |
| Controles cmd e cmd_salvar | Localizar cmd_salvar_Click | Evento Click associado ao prefixo mais longo | Teste de vínculo |
| Sub SemObjeto_Click, Function cmdSalvar_Total e Property Set | Classificar | Três rotinas gerais acessíveis | Teste negativo |
| Cursor no End Sub e na linha vazia seguinte | Consultar contexto | Evento correto e depois (Geral)/(Declarações) | Teste de fronteira |

## Encerramento

T01–T03 exigem npm test e npm run typecheck. Na etapa 2, reunir 02 e 03, conferir o catálogo real com as opções da barra e executar npm run build além dos dois comandos. QA de 05 deve incluir classe, módulo, formulário, controle e designer.
