import assert from 'node:assert/strict'
import test from 'node:test'
import { definitionNamesMatch, scanDefinitions, symbolAt } from '../src/renderer/src/definition-scanner.ts'
import type { ProcedureInput } from '../src/renderer/src/procedure-types.ts'

const stamp = { key: 'origem-descartavel', generation: 0, editVersion: 0 }
const input = (lines: string[], kind: ProcedureInput['kind'] = 'Módulo'): ProcedureInput =>
  ({ text: lines.join('\n'), kind, stamp })
const position = (lineNumber: number, column: number) => ({ lineNumber, column })

test('indexa variáveis e constantes múltiplas nas colunas físicas', () => {
  const source = input([
    'Dim a(1, 2) As Long, b As String',
    'Private WithEvents botao As Caixa',
    'Public conexão As New Biblioteca.Cliente',
    'Global opção As Long',
    'Const Quando = #12/30/2026 1:23 PM#, Legenda = "x, y: ""z""", Dois = 2',
    'Sub Rodar()',
    '  Static último&, buffer(1, 2) As Byte',
    '  Const Limite = 1, Mínimo = 0',
    'End Sub',
  ])
  const declarations = scanDefinitions(source)
  assert.deepEqual(declarations.map(({ name, kind, position }) => [name, kind, position]), [
    ['a', 'variable', position(1, 5)], ['b', 'variable', position(1, 22)],
    ['botao', 'variable', position(2, 20)], ['conexão', 'variable', position(3, 8)],
    ['opção', 'variable', position(4, 8)], ['Quando', 'constant', position(5, 7)],
    ['Legenda', 'constant', position(5, 38)], ['Dois', 'constant', position(5, 63)],
    ['Rodar', 'sub', position(6, 5)], ['último&', 'variable', position(7, 10)],
    ['buffer', 'variable', position(7, 19)], ['Limite', 'constant', position(8, 9)],
    ['Mínimo', 'constant', position(8, 21)],
  ])
  const [, , events, typed, global] = declarations
  assert.equal(events.visibility, 'private')
  assert.deepEqual(typed.declaredType, { name: 'Cliente', qualifier: 'Biblioteca' })
  assert.equal(global.visibility, 'public')
  assert.equal(declarations[0].container, null)
  assert.equal(declarations[9].container?.id, declarations[8].id)
})

test('mantém os intervalos físicos de parâmetros homônimos e de cada acessor', () => {
  const source = input([
    '#If Win32 Then', 'Public _', 'Function Calcular&(ByVal valor As Long, _',
    '   Optional ByRef dia As Date = #1/1/2026 1:30 PM#, _',
    '   ParamArray extras() As Variant) As Long', 'End Function',
    '#Else', 'Private Function Calcular&(ByRef valor As Pedido)', 'End Function', '#End If',
    'Property Get Total() As Long: End Property',
    'Property Let Total(ByVal valor As Long): End Property',
    'Property Set Total(ByVal valor As Pedido): End Property',
  ])
  const declarations = scanDefinitions(source)
  assert.equal(new Set(declarations.map(({ id }) => id)).size, declarations.length)
  const routines = declarations.filter(({ kind }) => kind === 'function')
  const parameters = declarations.filter(({ name }) => name === 'valor')
  assert.deepEqual(routines.map(({ name, position, visibility }) => [name, position, visibility]), [
    ['Calcular&', position(3, 10), 'public'], ['Calcular&', position(8, 18), 'private'],
  ])
  assert.deepEqual(parameters.slice(0, 2).map(({ position, container, scope }) => [position, container?.id, scope]), [
    [position(3, 26), routines[0].id, { start: position(2, 1), end: position(6, 12) }],
    [position(8, 34), routines[1].id, { start: position(8, 1), end: position(9, 12) }],
  ])
  assert.deepEqual(declarations.filter(({ kind }) => kind === 'parameter').map(({ name }) => name),
    ['valor', 'dia', 'extras', 'valor', 'valor', 'valor'])
  assert.deepEqual(declarations.filter(({ name }) => name === 'Total').map(({ kind }) => kind),
    ['property-get', 'property-let', 'property-set'])
})

test('indexa tipos, membros e o nome do componente da amostra de QA', () => {
  const source = input([
    'Attribute VB_Name = "Origem"', 'Option Explicit', 'Private saldo As Long', 'Private Const Taxa = 2',
    'Private Type Pedido', '    Codigo As Long', 'End Type',
    'Private Enum Estado', '    Aberto = 1', 'End Enum',
    'Public Sub Rodar(ByVal valor As Long)', '    Dim item As Pedido, total As Long',
    '    total = valor + Taxa + saldo', '    item.Codigo = total', '    Call Gravar',
    '    total = Somar(total)', '    Dim cliente As ClienteVB', '    total = Estado.Aberto',
    '    Call Comum', '    Debug.Print "Somar": Rem Gravar', 'End Sub',
  ])
  const declarations = scanDefinitions(source)
  assert.deepEqual(declarations.map(({ name, position }) => [name, position]), [
    ['Origem', position(1, 22)], ['saldo', position(3, 9)], ['Taxa', position(4, 15)],
    ['Pedido', position(5, 14)], ['Codigo', position(6, 5)], ['Estado', position(8, 14)],
    ['Aberto', position(9, 5)], ['Rodar', position(11, 12)], ['valor', position(11, 24)],
    ['item', position(12, 9)], ['total', position(12, 25)], ['cliente', position(17, 9)],
  ])
  const [, , , type, field, enumeration, member, routine, , item] = declarations
  const codigo = symbolAt(source.text, position(14, 12), source.kind)
  assert.deepEqual(codigo, { name: 'Codigo', qualifier: 'item', range: { start: position(14, 10), end: position(14, 16) } })
  assert.equal(codigo?.qualifier, item.name)
  assert.equal(item.declaredType?.name, type.name)
  assert.equal(item.container?.id, routine.id)
  assert.equal(field.container?.id, type.id)
  assert.equal(member.container?.id, enumeration.id)
  const calls = scanDefinitions(input([
    'Public Sub Gravar()', 'End Sub', 'Public Function Somar(ByVal n As Long) As Long', 'Somar = n', 'End Function',
  ]))
  const renamed = scanDefinitions(input(['Attribute VB_Name = "ClienteVB"', 'Option Explicit'], 'Classe'))
  assert.deepEqual(renamed.map(({ name, kind, position }) => [name, kind, position]),
    [['ClienteVB', 'component', position(1, 22)]])
  assert.deepEqual(scanDefinitions(input(['Option Explicit', 'Attribute VB_Name = "Tarde"'], 'Classe')), [])

  const references = [
    [12, 18, 'Pedido'], [13, 5, 'total'], [13, 13, 'valor'], [13, 21, 'Taxa'], [13, 28, 'saldo'],
    [14, 5, 'item'], [14, 12, 'Codigo', 'item'], [15, 10, 'Gravar'], [16, 13, 'Somar'],
    [17, 20, 'ClienteVB'], [18, 14, 'Estado'], [18, 23, 'Aberto', 'Estado'],
  ] as const
  for (const [line, column, name, qualifier] of references) {
    const symbol = symbolAt(source.text, position(line, column), source.kind)
    assert.equal(symbol?.name, name, `L${line}:${column}`)
    assert.equal(symbol?.qualifier, qualifier, `L${line}:${column}`)
    assert.equal([...declarations, ...calls, ...renamed].filter((entry) => definitionNamesMatch(entry.name, name)).length, 1)
  }
  assert.deepEqual(calls.filter(({ kind }) => kind !== 'parameter').map(({ name, position }) => [name, position]),
    [['Gravar', position(1, 12)], ['Somar', position(3, 17)]])
  assert.equal(symbolAt(source.text, position(20, 19), source.kind), null)
  assert.equal(symbolAt(source.text, position(20, 34), source.kind), null)
})

test('usa UTF-16 e aceita o fim da palavra sem atravessar espaços', () => {
  const source = input(['  x = "😀": Dim 𐐀ção$: Calcular  ', '  Modulo.Calcular', '  Me.Total', '  x = total# + 1'])
  const first = source.text.split('\n')[0]
  const declarationColumn = first.indexOf('𐐀ção$') + 1
  const nameEnd = declarationColumn + '𐐀ção$'.length
  const [declaration] = scanDefinitions(source)
  assert.equal(declaration.name, '𐐀ção$')
  assert.deepEqual(declaration.position, position(1, declarationColumn))
  assert.deepEqual(symbolAt(source.text, position(1, nameEnd), source.kind), {
    name: '𐐀ção$', range: { start: position(1, declarationColumn), end: position(1, nameEnd) },
  })
  assert.equal(symbolAt(source.text, position(1, declarationColumn - 1), source.kind), null)
  assert.equal(symbolAt(source.text, position(1, first.length), source.kind), null)
  assert.equal(symbolAt(source.text, position(1, 0), source.kind), null)
  assert.equal(symbolAt(source.text, position(2, 10), source.kind)?.qualifier, 'Modulo')
  assert.equal(symbolAt(source.text, position(3, 3), source.kind), null)
  assert.equal(symbolAt(source.text, position(3, 5), source.kind), null)
  assert.equal(symbolAt(source.text, position(3, 7), source.kind)?.qualifier, 'Me')
  assert.equal(symbolAt(source.text, position(4, 12), source.kind)?.name, 'total#')

  assert.equal(definitionNamesMatch('Ação', 'AÇÃO$'), true)
  assert.equal(definitionNamesMatch('ação$', 'AÇÃO$'), true)
  assert.equal(definitionNamesMatch('ação$', 'AÇÃO&'), false)
  assert.equal(definitionNamesMatch('Acao', 'AÇÃO'), false)
})

test('fornece o tipo declarado da variável para distinguir campos homônimos', () => {
  const source = input([
    'Private Type Pedido', '  Codigo As Long', 'End Type',
    'Private Type Produto', '  Codigo As String', 'End Type',
    'Sub Alterar()', '  Dim item As Pedido', '  item.Codigo = 123', 'End Sub',
  ])
  const symbol = symbolAt(source.text, position(9, 10), source.kind)
  const declarations = scanDefinitions(source)
  const variable = declarations.find(({ name, kind }) => kind === 'variable' && name === symbol?.qualifier)
  const owner = declarations.find(({ name, kind }) => kind === 'type' && name === variable?.declaredType?.name)
  const sameName = declarations.filter(({ name, kind }) => kind === 'field' && name === symbol?.name)

  assert.equal(sameName.length, 2)
  assert.equal(owner?.name, 'Pedido')
  assert.deepEqual(sameName.filter(({ container }) => container?.id === owner?.id).map(({ position }) => position),
    [position(2, 3)])
})

test('ignora designer, literais, comentários, Attribute, diretivas e Declare', () => {
  const source = input([
    'VERSION 5.00', 'Begin VB.Form Tela', '    Caption = "Dim Falso"', '    Dim Falso As Long', 'End',
    'Attribute VB_Name = "Componente"', 'Attribute VB_Description = "Dim Falso"', '#Const Falso = 1',
    'Private Declare Function Falso Lib "api" (ByVal Fantasma As Long) As Long',
    '  Alvo = "um ""Dim Falso"" literal"', "  ' Dim Falso", '100 Rem Dim Falso',
    '  x = #12/30/2026 1:10 PM#: Dim Visivel As Long', '  If ok Then Rem Dim Falso',
    '  Dim outro As ClienteVB', '  Falso = outro',
  ], 'Formulário')
  assert.deepEqual(scanDefinitions(source).map(({ name }) => name), ['Componente', 'Visivel', 'outro'])
  for (const [line, column] of [[3, 6], [4, 10], [6, 23], [7, 30], [8, 10], [9, 60], [10, 24],
    [11, 9], [12, 15], [13, 23], [14, 24], [15, 3]]) {
    assert.equal(symbolAt(source.text, position(line, column), source.kind), null, `L${line}:${column}`)
  }
  assert.equal(symbolAt(source.text, position(15, 17), source.kind)?.name, 'ClienteVB')
  assert.equal(symbolAt(source.text, position(16, 3), source.kind)?.name, 'Falso')
})

test('retoma na próxima declaração inequívoca depois de um bloco ou continuação incompletos', () => {
  const source = input([
    'Type Incompleto', '  campo As Long', 'Public Enum Estado', '  Aberto', 'Sub Primeiro()',
    '  Dim rascunho( _', '  Dim real As Estado', 'End Sub', 'Dim fim As Long',
  ])
  const declarations = scanDefinitions(source)
  assert.deepEqual(declarations.map(({ name, kind, position }) => [name, kind, position]), [
    ['Incompleto', 'type', position(1, 6)], ['campo', 'field', position(2, 3)],
    ['Estado', 'enum', position(3, 13)], ['Aberto', 'enum-member', position(4, 3)],
    ['Primeiro', 'sub', position(5, 5)], ['rascunho', 'variable', position(6, 7)],
    ['real', 'variable', position(7, 7)], ['fim', 'variable', position(9, 5)],
  ])
  assert.equal(declarations[6].container?.id, declarations[4].id)
  assert.equal(declarations[7].container, null)
})
