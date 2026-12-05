import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { replaceSource } from '../src/main/source-replacement.ts'
import { SourceStore } from '../src/main/source-store.ts'
import { saveTabs } from '../src/renderer/src/save-tabs.ts'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import type { OpenTab, TabSession } from '../src/renderer/src/tab-session.ts'
import type { SaveFailure, SaveRequest, SaveResult, SourceFile } from '../src/shared/workspace.ts'

function file(id: string, path = `C:/${id}.bas`): SourceFile {
  return { id, kind: 'Módulo', name: `${id}.bas`, path }
}

function fixture() {
  return createTabSession(async (id) => ({
    documentKey: id, revision: `rev-${id}`, text: `base-${id}`, encoding: 'Windows-1252',
    bom: false, assumed: true, eol: 'none',
  }))
}

async function open(session: TabSession, source: SourceFile): Promise<OpenTab> {
  const tab = await session.open(source)
  assert.ok(tab)
  return tab
}

function edit(tab: OpenTab, text: string): void {
  const { document } = tab
  document.applyChanges(text, [], document.editVersion, document.editVersion + 1)
}

function saved(id: string): SaveResult {
  return { ok: true, revision: `next-${id}`, written: true, eol: 'none' }
}

function pendingSave() {
  let resolve!: (result: SaveResult) => void
  let reject!: (error: Error) => void
  const promise = new Promise<SaveResult>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  return { promise, resolve, reject }
}

test('captura o lote inteiro de imediato, grava em ordem e recalcula alterações ao final', async () => {
  const session = fixture()
  const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map((id) => open(session, file(id))))
  edit(a, 'primeira A')
  edit(b, 'primeira B')
  edit(c, 'primeira C')
  const first = pendingSave()
  const second = pendingSave()
  const requests: SaveRequest[] = []
  const send = (request: SaveRequest): Promise<SaveResult> => {
    requests.push(request)
    if (request.id === 'a') return first.promise
    if (request.id === 'b') return second.promise
    return Promise.resolve(saved(request.id))
  }

  const batch = saveTabs([a, b, a, c, d], send)
  assert.deepEqual(session.tabs.map((tab) => tab.document.saving), [true, true, true, false])
  assert.deepEqual(requests.map(({ id }) => id), ['a'])
  edit(c, 'edição posterior C')
  assert.deepEqual(await saveTabs(session.tabs, send), [])
  edit(d, 'edição posterior D')

  first.resolve(saved('a'))
  await setImmediate()
  assert.deepEqual(requests.map(({ id }) => id), ['a', 'b'])
  assert.equal(a.document.dirty, false)
  assert.equal(a.document.saving, false)
  edit(a, 'edição posterior A')
  second.resolve(saved('b'))

  assert.deepEqual(await batch, [
    { key: 'a', status: 'changed' }, { key: 'b', status: 'saved' }, { key: 'c', status: 'changed' },
  ])
  assert.deepEqual(requests, [
    { id: 'a', revision: 'rev-a', text: 'primeira A' },
    { id: 'b', revision: 'rev-b', text: 'primeira B' },
    { id: 'c', revision: 'rev-c', text: 'primeira C' },
  ])
  assert.deepEqual(session.tabs.map((tab) => tab.document.dirty), [true, false, true, true])
  assert.deepEqual([a.document.text, c.document.text, d.document.text], [
    'edição posterior A', 'edição posterior C', 'edição posterior D',
  ])
})

const incompatible: SaveFailure = {
  ok: false, code: 'unrepresentable', message: 'Caractere incompatível.', line: 2, column: 4,
}
const ipcFailure: SaveFailure = { ok: false, code: 'io', message: 'Canal indisponível.' }

for (const [scenario, failure, complete] of [
  ['erro de codificação', incompatible, (pending) => pending.resolve(incompatible)],
  ['rejeição IPC', ipcFailure, (pending) => pending.reject(new Error(
    "Error invoking remote method 'workspace:save-source': Error: Canal indisponível.",
  ))],
] as const satisfies ReadonlyArray<readonly [string, SaveFailure, (pending: ReturnType<typeof pendingSave>) => void]>) {
  test(`continua após ${scenario}, conserva o rascunho e reenvia apenas a aba corrigida`, async () => {
    const session = fixture()
    const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map((id) => open(session, file(id))))
    edit(a, 'nova A')
    edit(b, 'rascunho B')
    edit(c, 'nova C')
    const pending = pendingSave()
    const requests: SaveRequest[] = []
    const batch = saveTabs(session.tabs, (request) => {
      requests.push(request)
      return request.id === 'b' ? pending.promise : Promise.resolve(saved(request.id))
    })

    await setImmediate()
    assert.deepEqual(requests.map(({ id }) => id), ['a', 'b'])
    complete(pending)
    assert.deepEqual(await batch, [
      { key: 'a', status: 'saved' }, { key: 'b', status: 'failed', error: failure }, { key: 'c', status: 'saved' },
    ])
    assert.deepEqual(requests.map(({ id }) => id), ['a', 'b', 'c'])
    assert.deepEqual(session.tabs.map((tab) => tab.document.dirty), [false, true, false, false])
    assert.equal(d.document.text, 'base-d')
    assert.equal(b.document.text, 'rascunho B')
    assert.deepEqual(b.document.failure, failure)
    assert.equal(b.document.saving, false)

    edit(b, 'B corrigida')
    const retry: SaveRequest[] = []
    assert.deepEqual(await saveTabs(session.tabs, async (request) => {
      retry.push(request)
      return saved(request.id)
    }), [{ key: 'b', status: 'saved' }])
    assert.deepEqual(retry, [{ id: 'b', revision: 'rev-b', text: 'B corrigida' }])
    assert.equal(b.document.dirty, false)
    assert.equal(b.document.failure, undefined)
  })
}

test('finaliza cada salvamento individual na instância que forneceu sua revisão', async () => {
  const session = fixture()
  const tab = await open(session, file('a'))
  const original = tab.document
  edit(tab, 'rascunho antigo')
  const first = pendingSave()
  const oldSave = saveTabs([tab], () => first.promise)

  assert.equal(await session.reopen(tab), tab)
  const current = tab.document
  assert.notEqual(current, original)
  edit(tab, 'rascunho atual')
  const second = pendingSave()
  const newSave = saveTabs([tab], () => second.promise)

  first.resolve(saved('a'))
  assert.deepEqual(await oldSave, [{ key: 'a', status: 'saved' }])
  assert.equal(original.saving, false)
  assert.equal(original.dirty, false)
  assert.equal(current.saving, true)
  assert.equal(current.dirty, true)
  second.resolve(saved('a'))
  assert.deepEqual(await newSave, [{ key: 'a', status: 'saved' }])
  assert.equal(current.text, 'rascunho atual')
  assert.equal(current.dirty, false)
})

test('salva formatos distintos com o armazenamento de produção e preserva o conflito intermediário', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-save-tabs-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const sources = [
    { source: file('a', join(root, 'a.bas')), bytes: 'e70d0a58200d0a' },
    { source: file('b', join(root, 'b.cls')), bytes: 'efbbbf420a' },
    { source: file('c', join(root, 'c.frm')), bytes: 'feff0043000d000a0059000a' },
    { source: file('d', join(root, 'd.ctl')), bytes: '440d' },
  ]
  await Promise.all(sources.map(({ source, bytes }) => writeFile(source.path, Buffer.from(bytes, 'hex'))))
  const store = new SourceStore(replaceSource)
  const paths = new Map(sources.map(({ source }) => [source.id, source.path]))
  const session = createTabSession((id) => {
    const path = paths.get(id)
    assert.ok(path)
    return store.read(id, path)
  })
  const [a, b, c, d] = await Promise.all(sources.map(({ source }) => open(session, source)))
  edit(a, '€\nX \n')
  edit(b, 'rascunho\n')
  edit(c, '漢\nY\n')
  const external = Buffer.from('efbbbf65787465726e6f0a', 'hex')
  await writeFile(b.file.path, external)
  const cleanBefore = await stat(d.file.path, { bigint: true })
  const submitted: string[] = []
  const send = (request: SaveRequest): Promise<SaveResult> => {
    submitted.push(request.id)
    return store.save(request)
  }

  const results = await saveTabs(session.tabs, send)
  assert.deepEqual(results.map(({ key, status }) => [key, status]), [
    [a.key, 'saved'], [b.key, 'failed'], [c.key, 'saved'],
  ])
  const conflict = results[1]
  assert.equal(conflict.status, 'failed')
  assert.equal(conflict.error.code, 'conflict')
  assert.match(conflict.error.message, /fonte mudou/)
  assert.equal(b.document.dirty, true)
  assert.equal(b.document.text, 'rascunho\n')
  assert.deepEqual(await readFile(a.file.path), Buffer.from('800d0a58200d0a', 'hex'))
  assert.deepEqual(await readFile(b.file.path), external)
  assert.deepEqual(await readFile(c.file.path), Buffer.from('feff6f22000d000a0059000a', 'hex'))
  assert.deepEqual(await readFile(d.file.path), Buffer.from('440d', 'hex'))
  assert.equal((await stat(d.file.path, { bigint: true })).mtimeNs, cleanBefore.mtimeNs)
  assert.deepEqual(submitted, ['a', 'b', 'c'])

  const draft = b.document.text
  assert.equal(await session.reopen(b), b)
  edit(b, draft)
  assert.deepEqual(await saveTabs(session.tabs, send), [{ key: b.key, status: 'saved' }])
  assert.deepEqual(submitted, ['a', 'b', 'c', 'b'])
  assert.deepEqual(await readFile(b.file.path), Buffer.from('efbbbf72617363756e686f0a', 'hex'))
})
