import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, shallowRef } from 'vue'
import { createDefinitionController } from '../src/renderer/src/definition-controller.ts'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import { stampOf } from '../src/renderer/src/procedure-controller.ts'
import type { DefinitionOrigin, DefinitionViewer } from '../src/renderer/src/definition-types.ts'
import type { Workspace, SourceFile } from '../src/shared/workspace.ts'

const active = { kind: 'active' } as const
function setup(duplicate = false) {
  const file = (id: string): SourceFile => ({ id, kind: 'Módulo', path: id + '.bas', name: id })
  const files = ['a', 'b', 'c'].map(file)
  const ws = shallowRef<Workspace>({
    name: 'P', path: 'P.vbp', projects: [{ name: 'P', path: 'P.vbp', startup: false, files }], issues: [],
  })
  const text = new Map([['a', 'Sub Origem()\n Call Gravar\nEnd Sub'],
    ['b', 'Public Sub Gravar()\nEnd Sub'], ['c', duplicate ? 'Sub Gravar()\nEnd Sub' : '']])
  const session = createTabSession(async id => ({
    documentKey: id, text: text.get(id)!, revision: id, encoding: 'UTF-8', bom: false, assumed: false, eol: 'none',
  }))
  const log: string[] = []
  const state = { reject: false, lock: false, failed: '', wait: Promise.resolve(), inspections: 0 }
  const viewer: DefinitionViewer = {
    captureDefinitionOrigin: catalog => ({
      catalog, stamp: stampOf(session.activeTab!), position: { lineNumber: 2, column: 8 },
      viewState: { marker: 2 } as unknown as DefinitionOrigin['viewState'],
    }),
    revealDefinition(stamp, p) {
      if (state.reject) return false
      log.push(stamp.key + ':' + p.lineNumber + ':' + p.column)
      return true
    },
    restoreDefinitionOrigin(origin) { log.push('back:' + origin.stamp.key); return true },
  }
  const scope = effectScope()
  const ctl = scope.run(() => createDefinitionController({
    session, workspace: () => ws.value, viewer: () => viewer, locked: () => state.lock,
    inspect: async id => {
      state.inspections++
      await state.wait
      if (id === state.failed) throw Error('ausente')
      return { documentKey: id, text: text.get(id)! }
    },
  }))!
  return { scope, ws, session, files, text, state, ctl, log }
}

test('F12 abre somente o destino, volta uma vez e preserva a origem', async t => {
  const { scope, session, files, ctl, log, state } = setup()
  t.after(() => scope.stop())
  const a = await session.open(files[0])
  await ctl.goToDefinition(active)
  assert.deepEqual(log, ['b:1:12'])
  assert.equal(session.tabs.length, 2)
  assert.equal(ctl.canBack.value, true)
  state.lock = true
  await ctl.back()
  assert.equal(session.activeKey, 'b')
  state.lock = false
  await ctl.back()
  assert.equal(session.activeTab, a)
  assert.deepEqual(log, ['b:1:12', 'back:a'])
  assert.equal(ctl.canBack.value, false)
})

test('lista não expõe texto, recusa escolha vencida e confere o arquivo antes de ativar', async t => {
  const { scope, session, files, ctl, text, log } = setup(true)
  t.after(() => scope.stop())
  await session.open(files[0])
  await ctl.goToDefinition(active)
  assert.equal(ctl.candidates.value.length, 2)
  const first = ctl.candidates.value[0]
  assert(!('destination' in first))
  const choice = { candidateId: first.id, requestId: first.requestId }
  ctl.cancel()
  await ctl.goToDefinition(active)
  await ctl.choose(choice)
  assert.equal(ctl.candidates.value.length, 2)
  const current = ctl.candidates.value[0]
  text.set(current.documentKey, 'Sub Outra()\nEnd Sub')
  await ctl.choose({ candidateId: current.id, requestId: current.requestId })
  assert.equal(session.tabs.length, 1)
  assert.equal(ctl.canBack.value, false)
  assert.deepEqual(log, [])
})

test('troca de catálogo, cancelamento e edição anulam a inspeção em curso', async t => {
  for (const reason of ['catalog', 'selection', 'edit', 'cancel']) {
    const { scope, session, files, ctl, ws, state, log } = setup()
    t.after(() => scope.stop())
    const a = (await session.open(files[0]))!
    let release!: () => void
    state.wait = new Promise(resolve => { release = resolve })
    const work = ctl.goToDefinition(active)
    if (reason === 'catalog') ws.value = { ...ws.value }
    if (reason === 'selection') ctl.selectionChanged()
    if (reason === 'edit') a.document.applyChanges('novo', [], 1, 2)
    if (reason === 'cancel') ctl.cancel()
    release()
    await work
    assert.equal(session.tabs.length, 1)
    assert.equal(ctl.busy.value, false)
    assert.deepEqual(log, [])
  }
})

test('falha parcial exige escolha e modelo recusado não registra salto', async t => {
  const { scope, session, files, ctl, log, state } = setup()
  t.after(() => scope.stop())
  await session.open(files[0])
  state.failed = 'c'
  await ctl.goToDefinition(active)
  assert.equal(ctl.partial.value, true)
  assert.equal(ctl.candidates.value.length, 1)
  assert.deepEqual(log, [])
  state.reject = true
  const item = ctl.candidates.value[0]
  await ctl.choose({ candidateId: item.id, requestId: item.requestId })
  assert.equal(session.activeKey, 'a')
  assert.equal(ctl.canBack.value, false)
})

test('salto local registra a visão e uma edição posterior invalida o retorno', async t => {
  const { scope, session, files, ctl, text, log } = setup()
  t.after(() => scope.stop())
  text.set('a', text.get('a') + '\nPrivate Sub Gravar()\nEnd Sub')
  const a = (await session.open(files[0]))!
  await ctl.goToDefinition(active)
  assert.deepEqual(log, ['a:4:13'])
  assert.equal(ctl.canBack.value, true)
  a.document.applyChanges('novo', [], 1, 2)
  await ctl.back()
  assert.equal(ctl.canBack.value, false)
  assert.deepEqual(log, ['a:4:13'])
})

test('uma alteração na aba de destino invalida a lista antes da escolha', async t => {
  const { scope, session, files, ctl, log } = setup(true)
  t.after(() => scope.stop())
  const b = (await session.open(files[1]))!
  await session.open(files[0])
  await ctl.goToDefinition(active)
  const item = ctl.candidates.value.find(candidate => candidate.documentKey === b.key)!
  b.document.applyChanges('Sub Nova()\nEnd Sub', [], 1, 2)
  assert.equal(ctl.candidates.value.length, 0)
  await ctl.choose({ candidateId: item.id, requestId: item.requestId })
  assert.equal(session.activeKey, 'a')
  assert.deepEqual(log, [])
})

test('F12 sem identificador não consulta arquivos nem cria histórico', async t => {
  const { scope, session, files, ctl, text, log, state } = setup()
  t.after(() => scope.stop())
  text.set('a', "Sub A()\n' Call Gravar\nEnd Sub")
  await session.open(files[0])
  await ctl.goToDefinition(active)
  assert.match(ctl.notice.value, /identificador/)
  assert.equal(state.inspections, 0)
  assert.equal(ctl.canBack.value, false)
  assert.deepEqual(log, [])
})
