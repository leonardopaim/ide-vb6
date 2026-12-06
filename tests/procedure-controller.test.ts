import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope } from 'vue'
import { createProcedureController } from '../src/renderer/src/procedure-controller.ts'
import { scanProcedures } from '../src/renderer/src/procedure-scanner.ts'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import type { SourceFile } from '../src/shared/workspace.ts'
import type { ProcedurePosition } from '../src/renderer/src/procedure-types.ts'

function setup(text = 'Sub A()\nEnd Sub') {
  const session = createTabSession(async id => ({
    documentKey: id, text: id === 'b' ? '\n' + text : text, revision: id,
    encoding: 'UTF-8', bom: false, assumed: false, eol: 'none',
  }))
  const file = (id: string): SourceFile => ({ id, name: id, path: id + '.bas', kind: 'Módulo' })
  const scope = effectScope()
  const calls = { scans: 0, locked: false, jumps: [] as ProcedurePosition[] }
  const ctl = scope.run(() => createProcedureController({
    tabs: () => session.tabs, active: () => session.activeTab, locked: () => calls.locked,
    viewer: () => ({ revealProcedure: (_, p) => { calls.jumps.push(p); return true } }),
    scan: input => { calls.scans++; return scanProcedures(input) },
  }))!
  return { scope, calls, ctl, session, file }
}

test('10 mil linhas, 100 movimentos sem análise e uma análise após 20 edições', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const text = Array.from({ length: 500 }, (_, i) => 'Sub R' + i + '()' + '\n'.repeat(19) + 'End Sub').join('\n')
  const { session, file, calls, ctl, scope } = setup(text)
  const tab = (await session.open(file('a')))!
  const index = ctl.index.value!
  assert.equal(index.procedures.length, 500)
  for (let i = 0; i < 100; i++) {
    ctl.cursor({ stamp: index.stamp, position: { lineNumber: i * 20 + 2, column: 1 } })
    assert.equal(ctl.context.value?.procedureId, index.procedures[i].id)
  }
  for (let i = 0; i < 20; i++) {
    if (i) t.mock.timers.tick(20)
    tab.document.applyChanges(text + '\n' + i, [], i + 1, i + 2)
    assert.equal(ctl.index.value, null)
  }
  t.mock.timers.tick(149)
  assert.equal(calls.scans, 1)
  t.mock.timers.tick(1)
  assert.equal(calls.scans, 2)
  assert.equal(ctl.context.value?.procedureId, index.procedures[99].id)
  tab.document.applyChanges('', [], 21, 22)
  scope.stop()
  t.mock.timers.tick(200)
  assert.equal(calls.scans, 2)
})

test('cache por aba, eventos vencidos, edição inativa e reabertura', async () => {
  const { session, file, calls, ctl, scope } = setup()
  const a = (await session.open(file('a')))!
  const first = ctl.index.value!
  const request = { stamp: first.stamp, targetId: first.procedures[0].id }
  const b = (await session.open(file('b')))!
  for (let i = 0; i < 10; i++) session.activate(i % 2 ? b.key : a.key)
  assert.equal(calls.scans, 2)
  ctl.cursor({ stamp: first.stamp, position: { lineNumber: 2, column: 2 } })
  assert.equal(ctl.context.value?.procedureId, 'declarations')
  ctl.navigate(request)
  a.document.applyChanges('Sub B()\nEnd Sub', [], 1, 2)
  assert.equal(calls.scans, 2)
  session.activate(a.key)
  assert.equal(ctl.index.value!.procedures[0].name, 'B')
  ctl.navigate(request)
  await session.reopen(a)
  ctl.navigate(request)
  session.close(session.activeTab!)
  await session.open(file('a'))
  ctl.navigate(request)
  assert.deepEqual(calls.jumps, [])
  session.clear()
  assert.equal(ctl.index.value, null)
  assert.equal(ctl.flush(), false)
  scope.stop()
})

test('lista imediata usa o rascunho e só revela destinos atuais e desbloqueados', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { session, file, calls, ctl, scope } = setup()
  const tab = (await session.open(file('a')))!
  const old = ctl.index.value!
  tab.document.applyChanges('\nSub Atual()\nEnd Sub', [], 1, 2)
  assert.equal(ctl.flush(), true)
  const fresh = ctl.index.value!
  assert.equal(fresh.procedures[0].name, 'Atual')
  const request = { stamp: fresh.stamp, targetId: fresh.procedures[0].id }
  ctl.navigate({ stamp: old.stamp, targetId: old.procedures[0].id })
  ctl.navigate({ ...request, targetId: 'ausente' })
  calls.locked = true
  ctl.navigate(request)
  assert.equal(ctl.flush(), false)
  calls.locked = false
  ctl.navigate(request)
  t.mock.timers.tick(200)
  assert.equal(calls.scans, 2)
  assert.deepEqual(calls.jumps, [{ lineNumber: 2, column: 5 }])
  assert.equal(tab.document.dirty, true)
  scope.stop()
})

test('trocar de aba cancela a análise e descarta a escolha anterior mesmo com o mesmo ID', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { session, file, calls, ctl, scope } = setup()
  const tab = (await session.open(file('a')))!
  const original = ctl.index.value!
  const request = { stamp: original.stamp, targetId: original.procedures[0].id }
  tab.document.applyChanges('Sub B()\nEnd Sub', [], 1, 2)
  ctl.navigate(request)
  await session.open(file('b'))
  t.mock.timers.tick(200)
  assert.equal(calls.scans, 2)
  session.activate(tab.key)
  assert.equal(ctl.index.value!.procedures[0].id, request.targetId)
  ctl.navigate(request)
  assert.deepEqual(calls.jumps, [])
  assert.equal(calls.scans, 3)
  scope.stop()
})
