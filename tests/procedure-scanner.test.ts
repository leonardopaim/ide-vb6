import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SourceKind } from '../src/shared/workspace.ts'
import { scanProcedures } from '../src/renderer/src/procedure-scanner.ts'

const stamp = { key: 'aba-1', generation: 2, editVersion: 3 }

function scan(text: string, kind: SourceKind = 'Módulo') {
  return scanProcedures({ stamp, text, kind })
}

function position(lineNumber: number, column: number) {
  return { lineNumber, column }
}

test('reconhece as cinco categorias, escopos e Static sem alterar a grafia', () => {
  const { procedures } = scan([
    'pRiVaTe sTaTiC SuB Ação_2: End Sub',
    'PUBLIC FUNCTION Preço2$(): End Function',
    'Friend Property Get Total() As Long: End Property',
    'Property Let Total(ByVal valor As Long): End Property',
    'Static Property Set Total(ByVal valor As Object): End Property',
  ].join('\n'))

  assert.deepEqual(procedures.map(({ name, kind, visibility, isStatic }) => [name, kind, visibility, isStatic]), [
    ['Ação_2', 'sub', 'private', true],
    ['Preço2$', 'function', 'public', false],
    ['Total', 'property-get', 'friend', false],
    ['Total', 'property-let', 'implicit', false],
    ['Total', 'property-set', 'implicit', true],
  ])
  assert.equal(new Set(procedures.map(({ id }) => id)).size, 5)
})

test('ignora comentários, Declare, eventos, chamadas, atributos e literais', () => {
  const result = scan([
    'VERSION 5.00',
    'Begin VB.Form frmVazio',
    '  Caption = "End: ""Sub Fantasma()"""',
    "  ' End",
    '  Rem End: Sub Fantasma',
    '  BeginProperty Font',
    '    BeginProperty Nested',
    '      Name = "BeginProperty"',
    '    EndProperty',
    '  EndProperty',
    '  Begin VB.Frame quadro',
    '    Sub IgnorarDesigner',
    '  End',
    'End',
    'Attribute VB_Name = "frmVazio"',
    'Private Declare Sub Externa Lib "x" ()',
    'Public Declare _',
    '    Function Externa2 Lib "x" () As Long',
    'Public Event Grava(ByVal valor As Long)',
    'Call FunctionFake',
    'End Sub',
    'Debug.Print "x""y: Sub Fantasma": Rem Function Fake',
    "x = 1 ' Sub Falsa(): _",
    'Rotulo: Rem Sub Falso: Sub Outro',
    '10 Rem numerado: Sub Falso',
    'Attribute Exemplo.VB_Description = "Sub Falsa()"',
  ].join('\n'), 'Formulário')

  assert.deepEqual(result.procedures, [])
  assert.deepEqual(result.designer, { start: position(2, 1), end: position(14, 3) })
  assert.deepEqual(result.declarations, position(16, 1))
})

test('preserva colunas UTF-16, continuação no nome e instruções na mesma linha', () => {
  const firstLine = 'Debug.Print "😀": Public Function _'
  const thirdLine = 'Sub Única: Mostra valor:="x": End Sub: Sub Outra(): End Sub'
  const result = scan([firstLine, '   Cálculo2#() As Double: End Function', thirdLine].join('\n'))
  const [calculo, unica, outra] = result.procedures

  assert.deepEqual(result.stamp, stamp)
  assert.deepEqual(calculo.namePosition, position(2, 4))
  assert.deepEqual(calculo.range, {
    start: position(1, firstLine.indexOf('Public') + 1),
    end: position(2, 38),
  })
  assert.deepEqual(unica.range, { start: position(3, 1), end: position(3, thirdLine.indexOf('End Sub') + 7) })
  assert.deepEqual(outra.namePosition, position(3, thirdLine.indexOf('Outra') + 1))
  const signature = result.codeLines[1]
  assert.equal(signature.text, 'Public Function Cálculo2#() As Double')
  assert.deepEqual(signature.segments, [
    { offset: 0, length: 'Public Function'.length, position: position(1, firstLine.indexOf('Public') + 1) },
    { offset: 16, length: 'Cálculo2#() As Double'.length, position: position(2, 4) },
  ])
  assert.ok(result.codeLines.some(({ text }) => text === 'Mostra valor:="x"'))
})

test('recupera rotinas incompletas no próximo cabeçalho e no fim do arquivo', () => {
  const result = scan([
    'Private Sub Primeira',
    '    Debug.Print 1',
    'Function Segunda(): Segunda = 3',
    'Sub Terceira: x = 1: Sub Quarta',
    '',
  ].join('\n'))

  assert.deepEqual(result.procedures.map(({ name, range }) => [name, range.start, range.end]), [
    ['Primeira', position(1, 1), position(2, 18)],
    ['Segunda', position(3, 1), position(3, 32)],
    ['Terceira', position(4, 1), position(4, 21)],
    ['Quarta', position(4, 22), position(5, 1)],
  ])
})

test('mantém modificadores continuados antes da categoria da rotina', () => {
  const result = scan([
    'Private _', '  Sub Teste()', 'End Sub',
    'Public Static _', ' Function Calcular()', 'End Function',
  ].join('\n'))
  assert.deepEqual(result.procedures.map(p => [p.visibility, p.isStatic, p.range.start, p.namePosition]), [
    ['private', false, position(1, 1), position(2, 7)],
    ['public', true, position(4, 1), position(5, 11)],
  ])
})

test('mantém cabeçalhos posteriores a continuações incompletas', () => {
  const result = scan([
    'Sub Primeira( _',
    'Function Segunda',
    'End Function',
    'Sub Terceira( _',
    'Rem comentário entre as rotinas',
    'Function Quarta: End Function',
  ].join('\n'))
  assert.deepEqual(result.procedures.map(({ name }) => name), ['Primeira', 'Segunda', 'Terceira', 'Quarta'])
})

test('mantém os dois-pontos de um literal de data na instrução original', () => {
  const result = scan('Debug.Print #12/25/2026 12:34:56 PM#: Sub Próxima: End Sub')
  assert.deepEqual(result.codeLines.map(({ text }) => text), [
    'Debug.Print #12/25/2026 12:34:56 PM#',
    'Sub Próxima',
    'End Sub',
  ])
})

test('distingue rotinas homônimas nos ramos de compilação condicional', () => {
  const text = [
    '#If Expressao Then',
    'Sub Alternativa',
    '#Else',
    'Sub Alternativa: End Sub',
    '#End If',
  ].join('\n')
  const result = scan(text)
  assert.deepEqual(result.declarations, position(2, 1))
  const procedures = result.procedures
  assert.deepEqual(procedures.map(({ name, namePosition }) => [name, namePosition]), [
    ['Alternativa', position(2, 5)],
    ['Alternativa', position(4, 5)],
  ])
  assert.notEqual(procedures[0].id, procedures[1].id)
  assert.deepEqual(scan(text).procedures, procedures)
})

test('recupera código após Attribute VB_Name mesmo com designer incompleto', () => {
  for (const kind of ['Formulário', 'Controle', 'Designer'] as const) {
    const result = scan([
      'VERSION 5.00',
      'Object = "{abc}#1.0#0"; "X.OCX"',
      'Begin Biblioteca.Componente controle',
      '  BeginProperty Fonte',
      '    Caption = "Attribute VB_Name"',
      'Attribute VB_Name = "Componente"',
      'Attribute VB_Exposed = False',
      '  Private Valor As Long',
      'Sub Real: End Sub',
    ].join('\n'), kind)
    assert.deepEqual(result.designer, { start: position(3, 1), end: position(5, 34) })
    assert.deepEqual(result.declarations, position(8, 3))
    assert.deepEqual(result.procedures.map(({ name }) => name), ['Real'])
  }
})

test('usa VB_Name como fronteira quando falta o Begin do cabeçalho persistido', () => {
  const result = scan([
    'VERSION 5.00',
    '  Caption = "Sub Falsa"',
    '  BeginProperty Fonte',
    '  EndProperty',
    'End',
    'Attribute VB_Name = "Componente"',
    'Option Explicit',
    'Sub Real: End Sub',
  ].join('\n'), 'Formulário')
  assert.deepEqual(result.declarations, position(7, 1))
  assert.deepEqual(result.codeLines.map(({ text }) => text), ['Option Explicit', 'Sub Real', 'End Sub'])
})

test('ignora os metadados de classe e usa o primeiro código significativo para declarações', () => {
  const result = scan([
    'VERSION 1.0 CLASS',
    'BEGIN',
    "  MultiUse = -1 'True",
    'END',
    'Attribute VB_Name = "Cliente"',
    'Attribute VB_PredeclaredId = False',
    '',
    "  ' comentário",
    '  Option Explicit',
    'Sub Real: End Sub',
  ].join('\n'), 'Classe')

  assert.equal(result.designer, null)
  assert.deepEqual(result.declarations, position(9, 3))
  assert.deepEqual(result.codeLines.map(({ text }) => text), ['Option Explicit', 'Sub Real', 'End Sub'])
  assert.deepEqual(scan('  Sub Solo: End Sub', 'Formulário').declarations, position(1, 3))
  assert.deepEqual(scan('').declarations, position(1, 1))
  assert.deepEqual(scan('Attribute VB_Name = "M"\nRem comentário').declarations, position(1, 1))
})

test('repete as oito coordenadas da amostra de referência da spec 05', () => {
  const text = [
    'VERSION 5.00',
    'Begin VB.Form frmVenda',
    '   Caption = "Sub Fantasma()"',
    '   Begin VB.Frame fraDados',
    '      Begin VB.CommandButton cmdSalvar',
    '      End',
    '      Begin VB.TextBox txtItem',
    '         Index = 0',
    '      End',
    '      Begin VB.TextBox txtItem',
    '         Index = 1',
    '      End',
    '   End',
    '   Begin VB.Menu mnuSair',
    '   End',
    'End',
    'Attribute VB_Name = "frmVenda"',
    'Option Explicit',
    'Private WithEvents srv As Servico',
    'Private Declare Function Externa Lib "teste" () As Long',
    "' Sub Ignorar()",
    'Private Sub Form_Load()',
    'End Sub',
    '',
    'Private Sub cmdSalvar_Click()',
    '    Recalcular',
    'End Sub',
    '',
    'Private Sub txtItem_Change(Index As Integer)',
    'End Sub',
    '',
    'Private Sub srv_Concluido()',
    'End Sub',
    '',
    'Private Static Sub Recalcular()',
    '    Debug.Print "Function Falsa()"',
    'End Sub',
    '',
    'Public Function Somar( _',
    '    ByVal valor As Long) As Long',
    '    Somar = valor',
    'End Function',
    '',
    'Public Property Get Total() As Long',
    '    Total = 0',
    'End Property',
    '',
    'Public Property Let Total(ByVal valor As Long)',
    'End Property',
  ].join('\n')
  const result = scan(text, 'Formulário')

  assert.deepEqual(result.declarations, position(18, 1))
  assert.deepEqual(result.designer, { start: position(2, 1), end: position(16, 3) })
  assert.deepEqual(result.procedures.map(({ name, namePosition }) => [name, namePosition]), [
    ['Form_Load', position(22, 13)],
    ['cmdSalvar_Click', position(25, 13)],
    ['txtItem_Change', position(29, 13)],
    ['srv_Concluido', position(32, 13)],
    ['Recalcular', position(35, 20)],
    ['Somar', position(39, 17)],
    ['Total', position(44, 21)],
    ['Total', position(48, 21)],
  ])
})
