# 01 — Reconhecimento de declarações

## Objetivo e liberação

HU-1, FR-001, NFR-001 e NFR-003 do [painel](README.md). Etapa 1, sem dependências. Reservar `src/renderer/src/definition-types.ts`, `src/renderer/src/definition-scanner.ts` e `tests/definition-scanner.test.ts` **(novos)**. Se necessário extrair auxiliares de `src/renderer/src/procedure-scanner.ts`, mantendo seus contratos e testes. Sem Electron nesta etapa.

## Desenho

Congelar C1–C4 antes de liberar 02 e 03. Reaproveitar scanProcedures em `src/renderer/src/procedure-scanner.ts:198`, suas linhas lógicas, segmentos e posições físicas. Evitar duas passagens completas do scanner de rotinas. Reconhecer o identificador no cursor ou imediatamente à esquerda no fim da palavra. Não atravessar espaços. Aceitar nomes acentuados e sufixos de tipo. Preservar a grafia e comparar sem caixa, com sufixo explícito compatível. Capturar qualificação simples como Modulo.Calcular e Me.Total.

Ignorar blocos de designer, Attribute como uso, strings com aspas duplicadas, datas, comentários com apóstrofo e Rem, palavras reservadas e Declare externo. Para nome de componente, extrair somente o valor de Attribute VB_Name no cabeçalho, com destino no primeiro caractere dentro das aspas. Sem ele não fabricar posição a partir do caminho.

| Família | Formas a reconhecer |
|---|---|
| Rotinas | Sub, Function e Property Get, Let, Set. Preservar homônimos, inclusive ramos condicionais |
| Parâmetros | ByVal, ByRef, Optional com valor padrão e ParamArray, inclusive assinatura continuada |
| Variáveis | Dim, Static, Private, Public, Global e WithEvents. Separar itens fora de parênteses e literais, inclusive arrays e As New |
| Constantes | Const local e de módulo, com escopo explícito ou implícito e vários itens |
| Tipos | Type e Enum, visibilidade, campos e membros até End Type ou End Enum, e componentes nomeados por VB_Name |

Usar o intervalo da rotina para locais e parâmetros. Campos pertencem ao tipo. Não criar declarações a partir de atribuições, de referências após As, de End ou de diretivas. Recuperar na próxima declaração inequívoca após edição incompleta. Cada posição deve apontar para a primeira unidade UTF-16 do nome original.

## Tarefas

- [x] T01 Escrever testes de categorias, limites de token, escopos, falsos positivos, Unicode, continuações e declarações múltiplas.
- [x] T02 Definir contratos e implementar C1 com coordenadas físicas.
- [x] T03 Conferir a amostra de 05 e regressão da barra local. Registrar assinaturas e invariantes para 02 e 03.

## Aceite

| Dado | Quando | Então | Prova |
|---|---|---|---|
| Dim a(1, 2) As Long, b As String | Indexar | Exatamente a e b nas colunas originais | Teste de scanner |
| Duas rotinas com parâmetro valor | Capturar os escopos | Intervalos distintos, incluindo continuações | Teste de scanner |
| Type, Enum e VB_Name | Indexar | Tipo, membros e componente com posição própria | Amostra 05 |
| Comentário, literal e designer | Pedir token | null, sem declaração falsa | Teste negativo |

Fechar T01–T03 com `npm test` e `npm run typecheck`. Em 05 conferir CS-1 no editor real.
