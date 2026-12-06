import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  filterQuickProcedures, procedureObjects, procedureSelect, quickProcedures,
} from '../src/renderer/src/procedure-presentation.ts'
import { DECLARATIONS_TARGET_ID, GENERAL_OBJECT_ID } from '../src/renderer/src/procedure-types.ts'
import type {
  IndexedProcedure, ProcedureIndex, ProcedureKind,
} from '../src/renderer/src/procedure-types.ts'

function routine(id: string, name: string, kind: ProcedureKind, lineNumber: number,
  label = name, objectId = GENERAL_OBJECT_ID, column = 5): IndexedProcedure {
  const namePosition = { lineNumber, column }
  return {
    id, name, kind, namePosition, objectId, label, visibility: 'implicit', isStatic: false,
    range: { start: namePosition, end: namePosition },
  }
}

const index: ProcedureIndex = {
  stamp: { key: 'formulário', generation: 1, editVersion: 7 },
  declarations: { lineNumber: 1, column: 1 },
  objects: [
    { id: 'salvar', label: 'cmdSalvar', kind: 'control', prefix: 'cmdSalvar' },
    { id: 'vazio', label: 'cmdAbrir', kind: 'control', prefix: 'cmdAbrir' },
    { id: 'form', label: 'frmPedidos', kind: 'root', prefix: 'Form' },
    { id: GENERAL_OBJECT_ID, label: '(Geral)', kind: 'general', prefix: null },
  ],
  procedures: [
    routine('conditional-1', 'Ação', 'sub', 3),
    routine('set', 'Cliente', 'property-set', 10, 'Cliente (Set)'),
    routine('get', 'Total', 'property-get', 15, 'Total (Get)'),
    routine('event', 'cmdSalvar_Click', 'sub', 20, 'Click', 'salvar'),
    routine('let', 'Total', 'property-let', 25, 'Total (Let)'),
    routine('conditional-2', 'ação', 'sub', 30),
  ],
}

test('ordena (Geral), raiz e demais objetos, preservando o catálogo', () => {
  assert.deepEqual(procedureObjects(index).map(({ label }) => label), [
    '(Geral)', 'frmPedidos', 'cmdAbrir', 'cmdSalvar',
  ])
  assert.equal(index.objects[0].id, 'salvar')
})

test('distingue acessores e declarações condicionais por rótulo e ID', () => {
  const accessorIndex: ProcedureIndex = {
    ...index,
    procedures: [routine('total-set', 'Total', 'property-set', 2, 'Total (Set)'), ...index.procedures],
  }
  const { options, value } = procedureSelect(accessorIndex, GENERAL_OBJECT_ID, DECLARATIONS_TARGET_ID)
  assert.equal(value, DECLARATIONS_TARGET_ID)
  const expected = [
    ['conditional-1', 'Ação (linha 3)'], ['conditional-2', 'ação (linha 30)'],
    ['set', 'Cliente (Set)'], ['get', 'Total (Get)'], ['let', 'Total (Let)'], ['total-set', 'Total (Set)'],
  ]
  assert.deepEqual(options.map(({ id, label }) => [id, label]), [
    [DECLARATIONS_TARGET_ID, '(Declarações)'], ...expected,
  ])
  assert.deepEqual(quickProcedures(accessorIndex).filter(({ id }) => id !== 'event')
    .map(({ id, label }) => [id, label]), expected)
})

test('distingue homônimos na mesma linha pela coluna de origem', () => {
  const sameLine: ProcedureIndex = {
    ...index,
    procedures: [routine('later', 'XYZ', 'sub', 8, 'XYZ', GENERAL_OBJECT_ID, 25), routine('first', 'XYZ', 'sub', 8)],
  }
  assert.deepEqual(quickProcedures(sameLine).map(({ label }) => label), [
    'XYZ (linha 8, coluna 5)', 'XYZ (linha 8, coluna 25)',
  ])
})

test('oferece seleção neutra no objeto manual mesmo quando há um único evento', () => {
  const manual = procedureSelect(index, 'salvar', null)
  assert.equal(manual.value, '')
  assert.equal(manual.placeholder, 'Selecione um procedimento')
  assert.equal(manual.disabled, false)
  assert.deepEqual(manual.options, [{ id: 'event', label: 'Click', fullName: 'cmdSalvar_Click' }])
  assert.equal(procedureSelect(index, 'salvar', 'event').value, 'event')
  assert.equal(procedureSelect(index, 'salvar', 'get').value, '')
})

test('indica objetos sem eventos e desabilita a escolha de procedimento', () => {
  assert.deepEqual(procedureSelect(index, 'vazio', null), {
    options: [], value: '', disabled: true, placeholder: 'Sem eventos implementados',
  })
})

test('a lista vazia de filtro mostra todas as rotinas com objeto, espécie e linha', () => {
  const entries = filterQuickProcedures(quickProcedures(index), '')
  assert.deepEqual(entries.map(({ id }) => id), ['conditional-1', 'conditional-2', 'set', 'event', 'get', 'let'])
  assert.deepEqual(entries.filter(({ id }) => id === 'event').map(({ objectLabel, kindLabel, lineNumber }) =>
    [objectLabel, kindLabel, lineNumber]), [['cmdSalvar', 'Sub', 20]])
})

test('filtra o catálogo inteiro por nome completo, objeto, evento e espécie, preservando acentos', () => {
  assert.equal(procedureSelect(index, 'salvar', 'event').value, 'event')
  const entries = quickProcedures(index)
  const ids = (query: string) => filterQuickProcedures(entries, query).map(({ id }) => id)
  assert.deepEqual(ids('tOtAL'), ['get', 'let'])
  assert.deepEqual(ids('cmdSALVAR'), ['event'])
  assert.deepEqual(ids('salvar_c'), ['event'])
  assert.deepEqual(ids('click'), ['event'])
  assert.deepEqual(ids('property let'), ['let'])
  assert.deepEqual(ids('GERAL'), ['conditional-1', 'conditional-2', 'set', 'get', 'let'])
  assert.deepEqual(ids('AÇÃO'), ['conditional-1', 'conditional-2'])
  assert.deepEqual(ids('acao'), [])
  assert.deepEqual(ids('.*'), [])
  assert.deepEqual(ids(' total'), [])
})
