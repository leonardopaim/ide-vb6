import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import { isShallow, watchEffect } from 'vue'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import type { OpenTab } from '../src/renderer/src/tab-session.ts'
import type { SourceDocument, SourceFile } from '../src/shared/workspace.ts'

function file(id: string, directory = id): SourceFile {
  return { id, kind: 'Módulo', name: 'Modulo.bas', path: `C:/${directory}/Modulo.bas` }
}

function source(documentKey: string, revision = `rev-${documentKey}`, text = documentKey): SourceDocument {
  return { documentKey, revision, text, encoding: 'Windows-1252', bom: false, assumed: true, eol: 'none' }
}

function pendingRead() {
  let resolve!: (source: SourceDocument) => void
  let reject!: (error: Error) => void
  const promise = new Promise<SourceDocument>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  return { promise, resolve, reject }
}

async function opened(result: Promise<OpenTab | undefined>): Promise<OpenTab> {
  const tab = await result
  assert.ok(tab)
  return tab
}

test('alias de outro projeto mantém o rascunho, a geração, o ID e a revisão de escrita', async () => {
  const reads: string[] = []
  const session = createTabSession(async (id) => {
    reads.push(id)
    return source('shared', `rev-${id}`, 'base')
  })
  const originalFile = file('project-a', 'shared')
  const aliasFile = file('project-b', 'shared')
  const original = await opened(session.open(originalFile))
  const generation = original.generation
  const draft = original.document
  draft.applyChanges('rascunho', [], 1, 2)

  assert.equal(await session.open(aliasFile), original)
  assert.equal(await session.open(originalFile), original)
  assert.equal(await session.open(aliasFile), original)
  assert.deepEqual(reads, ['project-a', 'project-b'])
  assert.deepEqual(session.tabs, [original])
  assert.equal(session.activeTab, original)
  assert.equal(original.file, originalFile)
  assert.deepEqual(original.ids, ['project-a', 'project-b'])
  assert.equal(original.generation, generation)
  assert.equal(original.document, draft)
  assert.deepEqual(draft.beginSave()?.request, { id: 'project-a', revision: 'rev-project-a', text: 'rascunho' })
})

test('homônimos em destinos diferentes mantêm estados independentes', async () => {
  const session = createTabSession(async (id) => source(id))
  const first = await opened(session.open(file('a')))
  const second = await opened(session.open(file('b')))
  first.document.applyChanges('rascunho a', [], 1, 2)

  assert.equal(first.file.name, second.file.name)
  assert.deepEqual(session.tabs.map(({ key }) => key), ['a', 'b'])
  assert.equal(first.document.dirty, true)
  assert.equal(second.document.dirty, false)
  assert.equal(second.document.text, 'b')
  assert.equal(session.activeKey, 'b')
})

test('duplo clique usa uma leitura e abas concorrentes seguem a ordem dos pedidos', async () => {
  const firstRead = pendingRead()
  const secondRead = pendingRead()
  const reads: string[] = []
  const session = createTabSession((id) => {
    reads.push(id)
    return id === 'a' ? firstRead.promise : secondRead.promise
  })
  const a = file('a')
  const first = session.open(a)
  const second = session.open(file('b'))
  const duplicate = session.open(a)
  await setImmediate()
  assert.deepEqual(reads, ['a'])
  secondRead.resolve(source('b'))
  firstRead.resolve(source('a'))

  assert.equal(await first, await duplicate)
  await second
  assert.deepEqual(reads, ['a', 'b'])
  assert.deepEqual(session.tabs.map(({ key }) => key), ['a', 'b'])
  assert.equal(session.activeKey, 'a')
})

test('a primeira solicitação conserva a origem quando aberturas concorrentes são aliases', async () => {
  const firstRead = pendingRead()
  const session = createTabSession(async (id) => id === 'a' ? firstRead.promise : source('shared', 'rev-b'))
  const first = session.open(file('a'))
  const alias = session.open(file('b'))
  firstRead.resolve(source('shared', 'rev-a'))

  const tab = await opened(first)
  assert.equal(await alias, tab)
  assert.equal(tab.document.id, 'a')
  assert.deepEqual(session.tabs, [tab])
})

test('ativar uma aba conhecida durante outra leitura mantém o foco na seleção mais recente', async () => {
  const pending = pendingRead()
  const session = createTabSession(async (id) => id === 'b' ? pending.promise : source(id))
  const original = await opened(session.open(file('a')))
  const opening = session.open(file('b'))
  assert.equal(session.activate(original.key), true)
  assert.equal(session.activate('ausente'), false)
  pending.resolve(source('b'))

  await opening
  assert.equal(session.activeTab, original)
  assert.deepEqual(session.tabs.map(({ key }) => key), ['a', 'b'])
})

test('leitura malsucedida mantém a última seleção válida e permite tentar novamente', async () => {
  const failure = new Error('leitura falhou')
  const failingRead = pendingRead()
  let attempts = 0
  const session = createTabSession(async (id) => {
    if (id === 'c') {
      attempts++
      if (attempts === 1) return failingRead.promise
    }
    return source(id)
  })
  await session.open(file('a'))
  const valid = session.open(file('b'))
  const failing = session.open(file('c'))
  const duplicate = session.open(file('c'))
  const errors = Promise.all([assert.rejects(failing, failure), assert.rejects(duplicate, failure)])
  await valid
  failingRead.reject(failure)
  await errors

  assert.equal(attempts, 1)
  assert.equal(session.activeKey, 'b')
  assert.deepEqual(session.tabs.map(({ key }) => key), ['a', 'b'])
  await session.open(file('c'))
  assert.equal(attempts, 2)
  assert.equal(session.activeKey, 'c')
})

test('limpar o catálogo invalida retornos e filas antigas, inclusive se o novo catálogo reutilizar o ID', async () => {
  const late = pendingRead()
  const reads: string[] = []
  const session = createTabSession(async (id) => {
    reads.push(id)
    return reads.length === 1 ? late.promise : source('new')
  })
  const old = session.open(file('a'))
  const queued = session.open(file('b'))
  await setImmediate()
  session.clear()
  assert.deepEqual(session.tabs, [])
  assert.equal(session.activeKey, undefined)
  const current = await opened(session.open(file('a')))
  late.resolve(source('old'))

  assert.equal(await old, undefined)
  assert.equal(await queued, undefined)
  assert.deepEqual(reads, ['a', 'a'])
  assert.deepEqual(session.tabs, [current])
  assert.equal(session.activeTab, current)
})

test('falha da leitura de um catálogo encerrado não chega ao catálogo atual', async () => {
  const late = pendingRead()
  const session = createTabSession(async (id) => id === 'antigo' ? late.promise : source(id))
  const obsolete = session.open(file('antigo'))
  await setImmediate()
  session.clear()
  const current = await opened(session.open(file('atual')))
  late.reject(new Error('catálogo encerrado'))

  assert.equal(await obsolete, undefined)
  assert.deepEqual(session.tabs, [current])
  assert.equal(session.activeTab, current)
})

test('fechar preserva o foco da inativa e escolhe a vizinha à direita ou à esquerda', async () => {
  const session = createTabSession(async (id) => source(id))
  const a = await opened(session.open(file('a')))
  const b = await opened(session.open(file('b')))
  const c = await opened(session.open(file('c')))
  session.activate(b.key)

  assert.equal(session.close(a), true)
  assert.equal(session.activeTab, b)
  const rightmost = await opened(session.open(file('d')))
  session.activate(b.key)
  assert.equal(session.close(b), true)
  assert.equal(session.activeTab, c)
  session.activate(rightmost.key)
  assert.equal(session.close(rightmost), true)
  assert.equal(session.activeTab, c)
  assert.equal(session.close(c), true)
  assert.deepEqual(session.tabs, [])
  assert.equal(session.activeKey, undefined)
  assert.equal(session.activeTab, undefined)
})

test('fechar esquece todos os aliases e a nova abertura relê a revisão e cria outra geração', async () => {
  const reads: string[] = []
  const session = createTabSession(async (id) => {
    reads.push(id)
    return source('shared', `rev-${reads.length}`)
  })
  const a = file('a')
  const b = file('b')
  const prior = await opened(session.open(a))
  await session.open(b)
  session.close(prior)
  const current = await opened(session.open(b))
  assert.deepEqual(current.ids, ['b'])
  assert.equal(await session.open(a), current)

  assert.deepEqual(reads, ['a', 'b', 'b', 'a'])
  assert.notEqual(current.generation, prior.generation)
  assert.equal(session.close(prior), false)
  current.document.applyChanges('edição', [], 1, 2)
  assert.equal(current.document.beginSave()?.request.revision, 'rev-3')
  assert.equal(current.document.id, 'b')
})

test('releitura atualiza somente o documento e a geração da aba de origem, sem roubar o foco', async () => {
  const reread = pendingRead()
  const reads: [string, string | undefined][] = []
  const session = createTabSession(async (id, interpretation) => {
    reads.push([id, interpretation])
    if (id === 'alias') return source('a')
    return interpretation ? reread.promise : source(id)
  })
  const a = await opened(session.open(file('a')))
  await session.open(file('alias'))
  const b = await opened(session.open(file('b')))
  const generation = a.generation
  const oldDocument = a.document
  oldDocument.applyChanges('rascunho', [], 1, 2)
  const reopening = session.reopen(a, 'UTF-8')
  reread.resolve({ ...source('a', 'reopened', 'ç'), encoding: 'UTF-8', assumed: false })

  assert.equal(await reopening, a)
  assert.deepEqual(reads, [['a', undefined], ['alias', undefined], ['b', undefined], ['a', 'UTF-8']])
  assert.equal(session.activeTab, b)
  assert.deepEqual(session.tabs, [a, b])
  assert.deepEqual(a.ids, ['a', 'alias'])
  assert.notEqual(a.generation, generation)
  assert.notEqual(a.document, oldDocument)
  assert.equal(a.document.text, 'ç')
  assert.equal(a.document.dirty, false)
  assert.equal(a.document.encoding, 'UTF-8')
  a.document.applyChanges('çá', [], 1, 2)
  assert.equal(a.document.beginSave()?.request.revision, 'reopened')
})

test('falha ou mudança de destino na releitura preserva estado, geração e vínculo com a aba', async () => {
  const failure = new Error('interpretação inválida')
  const session = createTabSession(async (_id, interpretation) => {
    if (interpretation === 'UTF-8') throw failure
    return source(interpretation ? 'outro-destino' : 'a')
  })
  const tab = await opened(session.open(file('a')))
  const generation = tab.generation
  const draft = tab.document
  draft.applyChanges('rascunho', [], 1, 2)

  await assert.rejects(session.reopen(tab, 'UTF-8'), failure)
  await assert.rejects(session.reopen(tab, 'Windows-1252'), /destino/i)
  assert.equal(session.activeTab, tab)
  assert.equal(tab.document, draft)
  assert.equal(tab.document.text, 'rascunho')
  assert.equal(tab.generation, generation)
})

test('retorno de releitura de aba fechada não substitui uma nova instância nem repete a revisão', async () => {
  const late = pendingRead()
  let reads = 0
  const session = createTabSession(async () => {
    reads++
    if (reads === 2) return late.promise
    return source('a', `rev-${reads}`)
  })
  const a = file('a')
  const original = await opened(session.open(a))
  const reopening = session.reopen(original)
  await setImmediate()
  session.close(original)
  const opening = session.open(a)
  await setImmediate()
  assert.equal(reads, 2)
  late.resolve(source('a', 'obsolete'))

  assert.equal(await reopening, undefined)
  const current = await opened(opening)
  current.document.applyChanges('edição', [], 1, 2)
  assert.equal(current.document.beginSave()?.request.revision, 'rev-3')
  assert.equal(session.activeTab, current)
})

test('Vue observa abas, seleção e edição rasa sem DOM, inclusive ao substituir o documento', async () => {
  const session = createTabSession(async (id, interpretation) => source(id, 'rev', interpretation ?? 'base'))
  const snapshots: [number, string | undefined, string | undefined][] = []
  const stop = watchEffect(() => {
    snapshots.push([session.tabs.length, session.activeKey, session.activeTab?.document.text])
  })
  try {
    const tab = await opened(session.open(file('a')))
    assert.equal(isShallow(tab.document), true)
    assert.deepEqual(snapshots.at(-1), [1, 'a', 'base'])
    tab.document.applyChanges('edição', [], 1, 2)
    await setImmediate()
    assert.deepEqual(snapshots.at(-1), [1, 'a', 'edição'])
    const attempt = tab.document.beginSave()
    assert.ok(attempt)
    tab.document.finishSave(attempt, { ok: true, revision: 'saved', written: true, eol: 'none' })
    assert.equal(tab.document.dirty, false)

    await session.reopen(tab, 'UTF-8')
    assert.deepEqual(snapshots.at(-1), [1, 'a', 'UTF-8'])
    session.clear()
    await setImmediate()
    assert.deepEqual(snapshots.at(-1), [0, undefined, undefined])
  } finally {
    stop()
  }
})

test('F12 não ativa nem registra destino vencido ou texto alterado', async () => {
  const read = pendingRead()
  const session = createTabSession(async id => id === 'b' ? read.promise : source(id))
  const a = await opened(session.open(file('a')))
  let current = true
  const opening = session.openIfCurrent(file('b'), 'b', 'b', () => current)
  await setImmediate()
  current = false
  read.resolve(source('b'))
  assert.equal(await opening, undefined)
  assert.equal(await session.openIfCurrent(file('b'), 'b', 'outra versão', () => true), undefined)
  assert.equal(await session.openIfCurrent(file('b'), 'outro destino', 'b', () => true), undefined)
  assert.deepEqual(session.tabs, [a])
  assert.equal(session.activeTab, a)
})

test('F12 deixa a abertura manual concorrente decidir a seleção', async () => {
  const read = pendingRead()
  const session = createTabSession(async id => id === 'b' ? read.promise : source(id))
  await opened(session.open(file('a')))
  const opening = session.openIfCurrent(file('b'), 'b', 'b', () => true)
  await setImmediate()
  const manual = session.open(file('c'))
  read.resolve(source('b'))
  assert.equal(await opening, undefined)
  assert.equal(await opened(manual), session.activeTab)
  assert.deepEqual(session.tabs.map(t => t.key), ['a', 'c'])
})

test('F12 aceita quebras normalizadas e não relê uma aba por alias', async () => {
  let reads = 0
  const session = createTabSession(async () => { reads++; return source('shared', 'rev', 'a\r\nb') })
  const tab = await opened(session.openIfCurrent(file('a'), 'shared', 'a\nb', () => true))
  assert.equal(tab.document.text, 'a\nb')
  assert.equal(await session.openIfCurrent(file('alias'), 'shared', 'a\nb', () => true), undefined)
  assert.equal(reads, 1)
})
