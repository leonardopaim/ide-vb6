import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDefinitionHistory } from '../src/renderer/src/definition-history.ts'
import type { DefinitionOrigin } from '../src/renderer/src/definition-types.ts'
import type { DocumentStamp } from '../src/renderer/src/procedure-types.ts'
import { createTabSession, type OpenTab } from '../src/renderer/src/tab-session.ts'
import type { Workspace } from '../src/shared/workspace.ts'

const catalog: Workspace = { name: 'Exemplo', path: 'Exemplo.vbp', projects: [], issues: [] }
const valid = () => true

function origin(stamp: DocumentStamp, lineNumber = 1): DefinitionOrigin {
  return {
    catalog,
    stamp,
    position: { lineNumber, column: 5 },
    viewState: {
      cursorState: [{
        inSelectionMode: true,
        selectionStart: { lineNumber, column: 2 },
        position: { lineNumber, column: 5 },
      }],
      viewState: {
        scrollLeft: lineNumber,
        firstPosition: { lineNumber, column: 1 },
        firstPositionDeltaTop: 3,
      },
      contributionsState: {},
    },
  }
}

function stampFor(tab: OpenTab): DocumentStamp {
  return { key: tab.key, generation: tab.generation, editVersion: tab.document.editVersion }
}

function setupSession() {
  const reads: string[] = []
  const session = createTabSession(async id => {
    reads.push(id)
    return {
      documentKey: id, revision: 'original', text: 'Sub Rotina()\nEnd Sub',
      encoding: 'UTF-8', bom: false, assumed: true, eol: 'LF',
    }
  })
  const open = async (id: string) => {
    const tab = await session.open({ id, kind: 'Módulo', name: id + '.bas', path: id + '.bas' })
    assert.ok(tab)
    return tab
  }
  const isValid = ({ catalog: sourceCatalog, stamp }: DefinitionOrigin) =>
    sourceCatalog === catalog && session.tabs.some(tab => tab.key === stamp.key &&
      tab.generation === stamp.generation && tab.document.editVersion === stamp.editVersion)

  return { session, reads, open, isValid }
}

test('de C volta para B e depois A até esvaziar o histórico', () => {
  const history = createDefinitionHistory()
  for (const key of ['A', 'B']) history.push(origin({ key, generation: 1, editVersion: 0 }))

  for (const key of ['B', 'A']) {
    const point = history.peekValid(valid)
    assert.ok(point)
    assert.equal(point.stamp.key, key)
    assert.equal(history.confirm(point), true)
  }
  assert.equal(history.peekValid(valid), undefined)
})

test('ao registrar 51 origens mantém as 50 mais recentes', () => {
  const history = createDefinitionHistory()
  const stamp = { key: 'A', generation: 1, editVersion: 0 }
  for (let line = 1; line <= 51; line++) history.push(origin(stamp, line))

  for (let line = 51; line >= 2; line--) {
    const point = history.peekValid(valid)
    assert.ok(point)
    assert.equal(point.position.lineNumber, line)
    assert.equal(history.confirm(point), true)
  }
  assert.equal(history.peekValid(valid), undefined)
})

test('guarda seleções e rolagens independentes para saltos na mesma aba', () => {
  const history = createDefinitionHistory()
  const stamp = { key: 'A', generation: 1, editVersion: 0 }
  const first = origin(stamp, 10)
  const second = origin(stamp, 20)
  history.push(first)
  history.push(second)
  first.viewState.cursorState[0].selectionStart = { lineNumber: 90, column: 1 }
  first.viewState.viewState.scrollLeft = 90

  const latest = history.peekValid(valid)
  assert.ok(latest)
  assert.deepEqual(latest, second)
  assert.equal(history.confirm(latest), true)

  const earlier = history.peekValid(valid)
  assert.ok(earlier)
  assert.deepEqual(earlier, origin(stamp, 10))
  assert.strictEqual(earlier.catalog, catalog)
  assert.equal(history.confirm(earlier), true)
})

test('peekValid descarta só os inválidos consecutivos no topo', () => {
  const history = createDefinitionHistory()
  const stamp = { key: 'A', generation: 1, editVersion: 0 }
  for (let line = 1; line <= 4; line++) history.push(origin(stamp, line))

  const examined: number[] = []
  const point = history.peekValid(({ position }) => {
    examined.push(position.lineNumber)
    return position.lineNumber === 2
  })
  assert.ok(point)
  assert.equal(point.position.lineNumber, 2)
  assert.deepEqual(examined, [4, 3, 2])
  assert.equal(history.confirm(point), true)
  assert.equal(history.peekValid(valid)?.position.lineNumber, 1)
})

test('uma restauração recusada preserva a origem até a confirmação', () => {
  const history = createDefinitionHistory()
  const source = origin({ key: 'A', generation: 1, editVersion: 0 })
  history.push(source)
  history.push(source)

  const point = history.peekValid(valid)
  assert.ok(point)
  let canRestore = false
  const tryRestore = (entry: DefinitionOrigin) => canRestore && history.confirm(entry)
  assert.equal(tryRestore(point), false)
  const retry = history.peekValid(valid)
  assert.strictEqual(retry, point)

  canRestore = true
  assert.equal(tryRestore(retry), true)
  assert.equal(history.confirm(point), false)
  assert.deepEqual(history.peekValid(valid), source)
})

test('uma aba fechada deixa de ser origem e voltar não relê nem reabre a aba', async () => {
  const { session, reads, open, isValid } = setupSession()
  const history = createDefinitionHistory()
  const a = await open('A')
  history.push(origin(stampFor(a)))
  const b = await open('B')
  history.push(origin(stampFor(b)))
  await open('C')
  assert.equal(session.close(b), true)

  const point = history.peekValid(isValid)
  assert.ok(point)
  assert.equal(point.stamp.key, a.key)
  assert.equal(session.activate(point.stamp.key), true)
  assert.equal(history.confirm(point), true)
  assert.strictEqual(session.activeTab, a)
  assert.deepEqual(session.tabs.map(tab => tab.key), ['A', 'C'])
  assert.deepEqual(reads, ['A', 'B', 'C'])
  assert.equal(history.peekValid(isValid), undefined)
})

test('reabrir a mesma chave e reinterpretar a aba invalidam as gerações anteriores', async () => {
  const { session, open, isValid } = setupSession()
  const history = createDefinitionHistory()
  const original = await open('A')
  const originalStamp = stampFor(original)
  history.push(origin(originalStamp))
  assert.equal(session.close(original), true)

  const reopened = await open('A')
  const reopenedStamp = stampFor(reopened)
  assert.equal(reopenedStamp.key, originalStamp.key)
  assert.notEqual(reopenedStamp.generation, originalStamp.generation)
  assert.equal(history.peekValid(isValid), undefined)

  history.push(origin(reopenedStamp))
  assert.strictEqual(await session.reopen(reopened, 'Windows-1252'), reopened)
  assert.notEqual(reopened.generation, reopenedStamp.generation)
  assert.equal(history.peekValid(isValid), undefined)
})

test('editar invalida o ponto anterior e salvar sem outra edição preserva o ponto novo', async () => {
  const { open, isValid } = setupSession()
  const history = createDefinitionHistory()
  const tab = await open('A')
  const beforeEdit = stampFor(tab)
  history.push(origin(beforeEdit))
  tab.document.applyChanges('Sub Editada()\nEnd Sub', [], 1, 2)
  assert.equal(history.peekValid(isValid), undefined)

  const afterEdit = stampFor(tab)
  history.push(origin(afterEdit))
  const save = tab.document.beginSave()
  assert.ok(save)
  tab.document.finishSave(save, { ok: true, revision: 'salva', written: true, eol: 'LF' })
  assert.equal(tab.document.dirty, false)
  const point = history.peekValid(isValid)
  assert.ok(point)
  assert.deepEqual(point.stamp, afterEdit)
  assert.equal(history.confirm(point), true)
})

test('limpar ao trocar de catálogo invalida também a origem já consultada', async () => {
  const { session, open, isValid } = setupSession()
  const history = createDefinitionHistory()
  history.push(origin(stampFor(await open('A'))))
  history.push(origin(stampFor(await open('B'))))
  const point = history.peekValid(isValid)
  assert.ok(point)

  history.clear()
  session.clear()
  assert.equal(history.peekValid(valid), undefined)
  const current = origin(stampFor(await open('B')))
  history.push(current)
  assert.equal(history.confirm(point), false)
  assert.deepEqual(history.peekValid(isValid), current)
})
