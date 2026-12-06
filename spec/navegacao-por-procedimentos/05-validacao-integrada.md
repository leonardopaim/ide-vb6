# 05 — QA integrado e documentação

## Objetivo e cobertura

Validar HU-1 a HU-3, FR-001 a FR-007, NFR-001 a NFR-003 e CS-1 a CS-3 sem alterar fontes de trabalho. Ver contratos, decisões e critérios do [README](README.md).

## Execução e liberação

Etapa 4 após 01, 02, 03 e 04. Reservar build, janela Electron no Windows e diretório temporário exclusivo.

Escrita exclusiva em `README.md` da raiz. Reservar o painel ao orquestrador.

## Desenho e riscos

### Amostra de referência

Criar um .vbp descartável com Type=Exe e Form=frmVenda.frm, seguindo `tests/vb6-project.test.ts`. Copiar literalmente o bloco abaixo para o .frm sem linha inicial extra. As coordenadas usam o texto bruto completo. O objetivo é testar o editor sem compilar ou carregar bibliotecas.

```vb
VERSION 5.00
Begin VB.Form frmVenda
   Caption = "Sub Fantasma()"
   Begin VB.Frame fraDados
      Begin VB.CommandButton cmdSalvar
      End
      Begin VB.TextBox txtItem
         Index = 0
      End
      Begin VB.TextBox txtItem
         Index = 1
      End
   End
   Begin VB.Menu mnuSair
   End
End
Attribute VB_Name = "frmVenda"
Option Explicit
Private WithEvents srv As Servico
Private Declare Function Externa Lib "teste" () As Long
' Sub Ignorar()
Private Sub Form_Load()
End Sub

Private Sub cmdSalvar_Click()
    Recalcular
End Sub

Private Sub txtItem_Change(Index As Integer)
End Sub

Private Sub srv_Concluido()
End Sub

Private Static Sub Recalcular()
    Debug.Print "Function Falsa()"
End Sub

Public Function Somar( _
    ByVal valor As Long) As Long
    Somar = valor
End Function

Public Property Get Total() As Long
    Total = 0
End Property

Public Property Let Total(ByVal valor As Long)
End Property
```

Esperar (Geral), Form, fraDados, cmdSalvar, txtItem, mnuSair e srv. Conferir txtItem uma vez. fraDados e mnuSair não têm eventos. A posição de (Declarações) é linha 18, coluna 1.

| Objeto | Entrada | Identificador | Linha | Coluna |
| --- | --- | --- | --- | --- |
| Form | Load | Form_Load | 22 | 13 |
| cmdSalvar | Click | cmdSalvar_Click | 25 | 13 |
| txtItem | Change | txtItem_Change | 29 | 13 |
| srv | Concluido | srv_Concluido | 32 | 13 |
| (Geral) | Recalcular | Recalcular | 35 | 20 |
| (Geral) | Somar | Somar | 39 | 17 |
| (Geral) | Total (Get) | Total | 44 | 21 |
| (Geral) | Total (Let) | Total | 48 | 21 |

Criar também .bas com Sub sem modificador e comentários Rem, .cls com Friend Function, Class_Initialize e Property Set Cliente, .ctl com UserControl_Initialize e .dsr sem raiz reconhecida. Incluir um segundo arquivo com Somar em linha diferente. Variar Windows-1252, UTF-8 com BOM e quebras mistas. Registrar bytes antes e depois, seleção e estado dirty. Nos testes de desempenho, gerar 500 Subs de 20 linhas, incluindo assinatura e End Sub. Contar chamadas ao scanner com relógio controlado.

## Tarefas

- [x] T01 Rodar npm run verify. Revisar assinaturas, descarte, ausência de IPC novo e contagem de análises. Repetir testes pulados em ambiente compatível e registrar resultados.
- [x] T02 Executar npm start e a matriz abaixo. Registrar evidências de teclado, inspeção visual, posição e bytes. Distinguir ações simuladas das manuais.
- [x] T03 Atualizar o guia de uso com combinações de teclado, semântica de (Geral), limites de reconhecimento e ausência de geração de código. Conferir scripts, links e painel.

## Critérios de aceite

| Dado | Quando | Então | Verificação |
| --- | --- | --- | --- |
| Formulário original | Alternar objetos e percorrer as 8 entradas por cada via | 7 objetos, 4 eventos, 8 rotinas e 16 saltos corretos. Sem rotinas falsas | CS-1 e CS-2, tabela acima |
| Dois acessores Total | Filtrar total, escolher Let e mover o cursor para Get | Acessor correto em cada caso. Declarações aponta para 18/1 | Inspeção Monaco |
| Controle sem evento, array e WithEvents | Selecionar cada objeto | Estado vazio, array único e Concluido acessível. Sem inserção | Janela e bytes |
| Módulo, classe, controle e designer | Navegar entre os componentes | Class, UserControl, Set e fallback geral acessíveis conforme 02 | Roteiro por extensão |
| Rascunho, cursor e seleção | Alternar abas dez vezes, abrir lista, filtrar termo ausente e cancelar | Sem salto indevido, perda de foco original ou alteração no desfazer | CS-2, janela |
| Assinatura incompleta, busca e substituição | Editar, desfazer, refazer, reinterpretar e fechar a aba | Atualização correta, índice antigo descartado e pesquisa mantém seleção | Testes e janela |
| 10 mil linhas | Mover 100 vezes e fazer 20 edições rápidas | Zero análises por movimento e uma após a rajada | CS-3, contadores e relógio |
| Janela de 730 × 490, pesquisa aberta e teclado | Usar Tab, setas, Enter, Escape e atalhos existentes | Controles acessíveis, sem sobreposição ou conflito com Ctrl+O | Inspeção visual e teclado |
| Fontes limpos e alterados | Navegar sem editar e depois salvar explicitamente uma edição de controle | Bytes e revisão preservados pela navegação. Gravação posterior funciona | Comparação de bytes e contagem de escritas |

## Encerramento

Três verificações de encerramento, uma por tarefa. Reabrir a etapa afetada se houver regressão. HTTP de serviço, distribuição, publicação e compilação VB6 não se aplicam a esta mudança local de navegação.
