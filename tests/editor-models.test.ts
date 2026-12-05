import assert from 'node:assert/strict'
import test from 'node:test'
import { DocumentState } from '../src/renderer/src/document-state.ts'
import { createEditorModels } from '../src/renderer/src/editor-models.ts'

type Change = { undo?: boolean; redo?: boolean }
type View = { anchor: number; cursor: number; scroll: number }

class FakeModel {
  text: string
  version = 1
  disposed = 0
  unsubscribed = 0
  listeners: Array<(event: Change) => void> = []
  private readonly isAttached: () => boolean

  constructor(text: string, isAttached: () => boolean) {
    this.text = text
    this.isAttached = isAttached
  }

  getValue(): string { return this.text }
  getAlternativeVersionId(): number { return this.version }

  onDidChangeContent(listener: (event: Change) => void): { dispose(): void } {
    this.listeners.push(listener)
    return {
      dispose: () => {
        assert.equal(this.isAttached(), false, 'detach before unsubscribing')
        this.unsubscribed++
      },
    }
  }

  edit(text: string, version: number, event: Change = {}): void {
    this.text = text
    this.version = version
    // Keep callbacks reachable to simulate already queued delivery after disposal.
    for (const listener of this.listeners) listener(event)
  }

  dispose(): void {
    assert.equal(this.isAttached(), false, 'detach before disposing')
    this.disposed++
  }
}

function fixture() {
  const models: FakeModel[] = []
  const changes: Array<[string, number, string, Change, number, number]> = []
  let attached: FakeModel | null = null
  let view: View | null = null
  let onDetach: (() => void) | undefined
  const editor = createEditorModels<FakeModel, View, Change>({
    createModel(text) {
      const model: FakeModel = new FakeModel(text, () => attached === model)
      models.push(model)
      return model
    },
    setModel(model) {
      if (attached && !model) onDetach?.()
      attached = model
      view = null
    },
    saveViewState: () => view,
    restoreViewState: (state) => { view = state },
  }, (...change) => changes.push(change))
  return {
    editor, models, changes,
    get attached() { return attached },
    get view() { return view },
    set view(state) { view = state },
    set onDetach(listener: (() => void) | undefined) { onDetach = listener },
  }
}

function tab(key: string, generation: number, text = key) {
  return { key, generation, document: { text } }
}

test('alterna dez vezes com o mesmo modelo e restaura a seleção e a rolagem de cada aba', () => {
  const harness = fixture()
  const { editor, models } = harness
  const a = tab('a', 1)
  const b = tab('b', 2)
  const tabs = [a, b]
  const viewA = { anchor: 3, cursor: 8, scroll: 120 }
  const viewB = { anchor: 20, cursor: 12, scroll: 340 }

  editor.sync(tabs, 'a')
  const [modelA, modelB] = models
  harness.view = viewA
  modelA.edit('rascunho A', 2)
  a.document.text = 'rascunho A'
  editor.sync(tabs, 'a')
  assert.deepEqual(harness.view, viewA)
  editor.sync(tabs, 'b')
  harness.view = viewB
  modelB.edit('rascunho B', 2)

  const destinations = [
    { key: 'a', model: modelA, view: viewA },
    { key: 'b', model: modelB, view: viewB },
  ]
  for (let i = 0; i < 10; i++) {
    const { key, model, view } = destinations[i % destinations.length]
    editor.sync(tabs, key)
    assert.equal(harness.attached, model)
    assert.deepEqual(harness.view, view)
  }
  assert.equal(models.length, 2)
  assert.deepEqual(models.map((model) => model.getValue()), ['rascunho A', 'rascunho B'])
  assert.deepEqual(models.map((model) => model.listeners.length), [1, 1])
})

test('atribui edições, desfazer e refazer ao modelo de origem com as versões alternativas', () => {
  const harness = fixture()
  const tabs = [tab('a', 1), tab('b', 2)]
  harness.editor.sync(tabs, 'a')
  const [a, b] = harness.models
  a.edit('editado', 2)
  harness.editor.sync(tabs, 'b')
  a.edit('a', 1, { undo: true })
  harness.editor.sync(tabs, 'a')
  a.edit('editado', 2, { redo: true })

  assert.equal(b.getValue(), 'b')
  assert.deepEqual(harness.changes, [
    ['a', 1, 'editado', {}, 1, 2],
    ['a', 1, 'a', { undo: true }, 2, 1],
    ['a', 1, 'editado', { redo: true }, 1, 2],
  ])
})

test('reinterpretação invalida o evento antigo e descarta a visualização e o modelo uma vez', () => {
  const harness = fixture()
  const a = tab('a', 1)
  const b = tab('b', 2)
  harness.editor.sync([a, b], 'a')
  const [original, other] = harness.models
  harness.view = { anchor: 3, cursor: 8, scroll: 120 }
  harness.onDetach = () => original.edit('atrasado no desanexo', 2)

  const replacement = tab('a', 3, 'relido')
  harness.editor.sync([replacement, b], 'a')
  harness.onDetach = undefined
  original.edit('atrasado após descarte', 3)
  assert.deepEqual(harness.changes, [])
  assert.equal(harness.attached?.getValue(), 'relido')
  assert.equal(harness.view, null)
  assert.equal(other.disposed, 0)

  harness.attached?.edit('nova geração', 2)
  assert.deepEqual(harness.changes, [['a', 3, 'nova geração', {}, 1, 2]])
  harness.editor.dispose()
  assert.deepEqual(harness.models.map((model) => [model.disposed, model.unsubscribed]), [[1, 1], [1, 1], [1, 1]])
})

test('fechar uma aba inativa conserva a ativa e fechar a última desanexa o editor', () => {
  const harness = fixture()
  const a = tab('a', 1)
  const b = tab('b', 2)
  harness.editor.sync([a, b], 'a')
  const [first, second] = harness.models
  harness.view = { anchor: 1, cursor: 4, scroll: 50 }

  harness.editor.sync([a], 'a')
  second.edit('atrasado', 2)
  assert.deepEqual(harness.changes, [])
  assert.equal(harness.attached, first)
  assert.deepEqual(harness.view, { anchor: 1, cursor: 4, scroll: 50 })
  assert.equal(second.disposed, 1)

  harness.editor.sync([], undefined)
  first.edit('atrasado', 2)
  harness.editor.dispose()
  assert.equal(harness.attached, null)
  assert.deepEqual(harness.changes, [])
  assert.deepEqual(harness.models.map((model) => [model.disposed, model.unsubscribed]), [[1, 1], [1, 1]])
})

test('entrega o texto lógico da sessão com U+FEFF no corpo e as quebras LF', () => {
  const harness = fixture()
  const document = new DocumentState('id', {
    documentKey: 'a', revision: 'r1', encoding: 'UTF-8', bom: true, assumed: false,
    eol: 'CRLF', text: '\uFEFFprimeira\r\nsegunda',
  })

  harness.editor.sync([{ key: 'a', generation: 1, document }], 'a')
  assert.equal(harness.attached?.getValue(), '\uFEFFprimeira\nsegunda')
  harness.attached?.edit('\uFEFFprimeira\neditada', 2)
  assert.deepEqual(harness.changes, [['a', 1, '\uFEFFprimeira\neditada', {}, 1, 2]])
})
