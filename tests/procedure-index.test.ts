import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildProcedureIndex, contextAt } from '../src/renderer/src/procedure-index.ts'
import { scanProcedures } from '../src/renderer/src/procedure-scanner.ts'
import {
  DECLARATIONS_TARGET_ID, GENERAL_OBJECT_ID,
  type ProcedureIndex, type ProcedureInput,
} from '../src/renderer/src/procedure-types.ts'

const declarations = { objectId: GENERAL_OBJECT_ID, procedureId: DECLARATIONS_TARGET_ID }

function source(kind: ProcedureInput['kind'], text: string): ProcedureInput {
  return { kind, text, stamp: { key: 'teste', generation: 2, editVersion: 3 } }
}

function indexOf(kind: ProcedureInput['kind'], text: string) {
  const input = source(kind, text)
  return buildProcedureIndex(input, scanProcedures(input))
}

function procedureRows(index: ProcedureIndex) {
  const objects = new Map(index.objects.map(({ id, label }) => [id, label]))
  return index.procedures.map(({ objectId, label, name, namePosition }) => [
    objects.get(objectId), label, name, namePosition.lineNumber, namePosition.column,
  ])
}

test('amostra de 05 entrega sete objetos, oito rotinas e quatro eventos nas posições originais', () => {
  const input = source('Formulário', `VERSION 5.00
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
End Property`)
  const scan = scanProcedures(input)
  const index = buildProcedureIndex(input, scan)

  assert.deepEqual(index.stamp, input.stamp)
  assert.deepEqual(index.declarations, { lineNumber: 18, column: 1 })
  assert.deepEqual(index.objects.map(({ label }) => label).sort(), [
    '(Geral)', 'Form', 'cmdSalvar', 'fraDados', 'mnuSair', 'srv', 'txtItem',
  ].sort())
  const root = index.objects.find((object) => object.kind === 'root')
  assert.ok(root)
  assert.ok('instanceName' in root)
  assert.equal(root.instanceName, 'frmVenda')
  for (const label of ['fraDados', 'mnuSair']) {
    const object = index.objects.find((candidate) => candidate.label === label)
    assert.ok(object)
    assert.equal(index.procedures.some(({ objectId }) => objectId === object.id), false)
  }
  assert.deepEqual(procedureRows(index), [
    ['Form', 'Load', 'Form_Load', 22, 13],
    ['cmdSalvar', 'Click', 'cmdSalvar_Click', 25, 13],
    ['txtItem', 'Change', 'txtItem_Change', 29, 13],
    ['srv', 'Concluido', 'srv_Concluido', 32, 13],
    ['(Geral)', 'Recalcular', 'Recalcular', 35, 20],
    ['(Geral)', 'Somar', 'Somar', 39, 17],
    ['(Geral)', 'Total (Get)', 'Total', 44, 21],
    ['(Geral)', 'Total (Let)', 'Total', 48, 21],
  ])
  assert.deepEqual(index.procedures.map(({ objectId, label, ...routine }) => routine), scan.procedures)
})

test('módulo usa só (Geral) e conserva a grafia do nome, inclusive sufixos de tipo', () => {
  const index = indexOf('Módulo', `Attribute VB_Name = "Modulo"
Rem Sub Fantasma()
Sub Modulo_Click()
End Sub
Function Nome$()
End Function`)
  assert.deepEqual(index.objects.map(({ kind, label }) => [kind, label]), [['general', '(Geral)']])
  assert.deepEqual(procedureRows(index).map((row) => row.slice(0, 3)), [
    ['(Geral)', 'Modulo_Click', 'Modulo_Click'], ['(Geral)', 'Nome$', 'Nome$'],
  ])
})

test('classe reconhece Class e WithEvents com modificadores e continuação apenas no nível de módulo', () => {
  const index = indexOf('Classe', `VERSION 1.0 CLASS
BEGIN
  MultiUse = -1
END
Attribute VB_Name = "MinhaClasse"
Private _
    WithEvents _
    cliente_api As Lib.Cliente
Public WithEvents Reserva As Lib.Cliente
' Private WithEvents Comentario As Lib.Cliente
Private Sub Class_Initialize()
    Debug.Print "WithEvents Literal As Cliente"
    Private WithEvents Local As Cliente
End Sub
Private Sub Class_Terminate()
End Sub
Private Sub CLIENTE_API_Ao_Chegar()
End Sub
Private Sub Local_Click()
End Sub
Friend Function Verificar()
End Function
Public Property Set Cliente(ByVal valor As Object)
End Property`)
  assert.deepEqual(index.objects.map(({ kind, label }) => [kind, label]), [
    ['general', '(Geral)'], ['root', 'Class'], ['with-events', 'cliente_api'], ['with-events', 'Reserva'],
  ])
  assert.deepEqual(procedureRows(index).map((row) => row.slice(0, 3)), [
    ['Class', 'Initialize', 'Class_Initialize'], ['Class', 'Terminate', 'Class_Terminate'],
    ['cliente_api', 'Ao_Chegar', 'CLIENTE_API_Ao_Chegar'], ['(Geral)', 'Local_Click', 'Local_Click'],
    ['(Geral)', 'Verificar', 'Verificar'], ['(Geral)', 'Cliente (Set)', 'Cliente'],
  ])
})

test('formulário MDI e controle têm prefixo intrínseco mesmo quando a instância tem outro nome', () => {
  for (const [kind, prefix, instance] of [
    ['Formulário', 'MDIForm', 'frmPrincipal'],
    ['Controle', 'UserControl', 'ctlPainel'],
  ] as const) {
    const index = indexOf(kind, `VERSION 5.00
Begin VB.${prefix} ${instance}
   Begin VB.Timer Timer1
   End
End
Attribute VB_Name = "${instance}"
Private Sub ${prefix.toLowerCase()}_Initialize()
End Sub
Private Sub ${instance}_Initialize()
End Sub`)
    const root = index.objects.find(({ kind }) => kind === 'root')
    assert.ok(root)
    assert.equal(root.prefix, prefix)
    assert.ok('instanceName' in root)
    assert.equal(root.instanceName, instance)
    assert.deepEqual(procedureRows(index).map((row) => row.slice(0, 2)), [
      [prefix, 'Initialize'], ['(Geral)', `${instance}_Initialize`],
    ])
  }
})

test('designer usa instância de raiz identificável e preserva rotinas gerais sem raiz confiável', () => {
  const code = 'Attribute VB_Name = "Relatorio"\nPrivate Sub Relatorio_Ativar()\nEnd Sub'
  const recognized = indexOf('Designer', `VERSION 5.00\nBegin VB.DataReport Relatorio\nEnd\n${code}`)
  assert.deepEqual(recognized.objects.map(({ kind, prefix }) => [kind, prefix]), [
    ['general', null], ['root', 'Relatorio'],
  ])
  assert.deepEqual(procedureRows(recognized)[0].slice(0, 2), ['Relatorio', 'Ativar'])

  const opaque = indexOf('Designer', `VERSION 5.00\nBegin formato-opaco\nEnd\n${code}`)
  assert.deepEqual(opaque.objects.map(({ kind }) => kind), ['general'])
  assert.deepEqual(procedureRows(opaque)[0].slice(0, 2), ['(Geral)', 'Relatorio_Ativar'])
})

test('designer agrupa arrays sem depender de Index, ignora BeginProperty e preserva menus vazios', () => {
  const index = indexOf('Formulário', `VERSION 5.00
Begin VB.Form frmTela
   Begin VB.Frame frame
      Begin VB.TextBox txtItem
         Index = 4
      End
      Begin vb.textbox TXTITEM
      End
      BeginProperty estilos
         Begin VB.TextBox fantasma
         End
      EndProperty
   End
   Begin VB.Menu mnuArquivo
      Begin VB.Menu mnuSair
      End
   End
End
Private Sub TXTITEM_Change()
End Sub
Private Sub fantasma_Click()
End Sub`)
  assert.deepEqual(index.objects.map(({ kind, label }) => [kind, label]), [
    ['general', '(Geral)'], ['root', 'Form'], ['control', 'frame'], ['control', 'txtItem'],
    ['menu', 'mnuArquivo'], ['menu', 'mnuSair'],
  ])
  assert.deepEqual(procedureRows(index).map((row) => row.slice(0, 2)), [
    ['txtItem', 'Change'], ['(Geral)', 'fantasma_Click'],
  ])
})

test('somente Sub com sufixo usa o maior prefixo completo e colisão mantém a rotina em Geral', () => {
  const index = indexOf('Formulário', `VERSION 5.00
Begin VB.Form frmTela
   Begin VB.CommandButton cmd
   End
   Begin VB.CommandButton cmd_salvar
   End
   Begin VB.CommandButton cmdSalvar
   End
   Begin VB.CommandButton cmd_teste
   End
End
Private WithEvents CMD_TESTE As Botao
Private Sub CMD_salvar_Click()
End Sub
Private Sub cmd_teste_Click()
End Sub
Private Sub SemObjeto_Click()
End Sub
Private Function cmdSalvar_Total()
End Function
Private Property Set Cliente(ByVal valor As Object)
End Property
Private Sub cmd_()
End Sub`)
  assert.equal(index.objects.filter(({ prefix }) => prefix?.toLowerCase() === 'cmd_teste').length, 2)
  assert.equal(new Set(index.objects.map(({ id }) => id)).size, index.objects.length)
  assert.deepEqual(procedureRows(index).map((row) => row.slice(0, 2)), [
    ['cmd_salvar', 'Click'], ['(Geral)', 'cmd_teste_Click'], ['(Geral)', 'SemObjeto_Click'],
    ['(Geral)', 'cmdSalvar_Total'], ['(Geral)', 'Cliente (Set)'], ['(Geral)', 'cmd_'],
  ])
})

test('contexto cobre assinatura, corpo e fim físico do terminador e respeita os limites de linha e coluna', () => {
  const index = indexOf('Formulário', `Begin VB.Form frmTela
End
Option Explicit
  Private Sub Form_Load( _
      ByVal valor As Long)
    Debug.Print "😀"
End Sub

Public Sub Primeiro(): End Sub: Public Sub Segundo(): End Sub
Sub Incompleta()
    x = 1`)
  const [event, first, second, incomplete] = index.procedures
  const eventContext = { objectId: event.objectId, procedureId: event.id }
  for (const [lineNumber, column] of [[4, 3], [5, 1], [6, 20], [7, 1], [7, 7], [7, 8]]) {
    assert.deepEqual(contextAt(index, { lineNumber, column }), eventContext)
  }
  for (const [lineNumber, column] of [[1, 1], [3, 1], [4, 2], [6, 99], [7, 9], [8, 1], [11, 0], [12, 1]]) {
    assert.deepEqual(contextAt(index, { lineNumber, column }), declarations)
  }
  assert.equal(contextAt(index, first.range.end).procedureId, first.id)
  assert.deepEqual(contextAt(index, { lineNumber: 9, column: first.range.end.column + 1 }), declarations)
  assert.equal(contextAt(index, second.range.start).procedureId, second.id)
  assert.equal(contextAt(index, incomplete.range.end).procedureId, incomplete.id)
  assert.deepEqual(contextAt(index, { lineNumber: 11, column: incomplete.range.end.column + 1 }), declarations)
})

test('contexto conserva o fim físico do terminador quando o índice passa por um proxy', () => {
  const index = indexOf('Módulo', "Sub Exemplo()\nEnd Sub ' fim")
  const proxy = new Proxy(index, {})
  assert.equal(contextAt(proxy, { lineNumber: 2, column: 14 }).procedureId, index.procedures[0].id)
  assert.deepEqual(contextAt(proxy, { lineNumber: 2, column: 15 }), declarations)
})

test('100 movimentos em 10 mil linhas consultam o índice sem acessar novamente entrada ou scanner', (t) => {
  const text = Array.from({ length: 500 }, (_, i) => [
    `Sub Rotina${i}()`, ...Array<string>(18).fill('    x = 1'), 'End Sub',
  ].join('\n')).join('\n')
  const input = Proxy.revocable(source('Módulo', text), {})
  const scanOnce = t.mock.fn(scanProcedures)
  const scan = Proxy.revocable(scanOnce(input.proxy), {})
  const index = buildProcedureIndex(input.proxy, scan.proxy)
  input.revoke()
  scan.revoke()
  assert.equal(index.procedures.length, 500)
  for (let i = 0; i < 100; i++) {
    const routineIndex = i * 5
    const position = { lineNumber: routineIndex * 20 + 20, column: 8 }
    assert.equal(contextAt(index, position).procedureId, index.procedures[routineIndex].id)
  }
  assert.equal(scanOnce.mock.callCount(), 1)
})
