import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSearchController } from '../src/renderer/src/search-controller.ts'
import { createTabSession } from '../src/renderer/src/tab-session.ts'
import type { SourceFile, Workspace } from '../src/shared/workspace.ts'
import type { SearchQuery, SearchSource } from '../src/shared/search.ts'

const query: SearchQuery = { term: 'café', matchCase: false, wholeWord: true, projectIndex: null }

function setup() {
  const file = (id: string): SourceFile => ({ id, name: 'A', path: id + '/A.bas', kind: 'Módulo' })
  const workspace: Workspace = {
    name: 'Grupo', path: 'Grupo.vbg', issues: [],
    projects: [['a', 'b'], ['alias', 'c']].map((ids, i) => ({
      name: 'P', path: i + '.vbp', startup: !i, files: ids.map(file),
    })),
  }
  const disk = new Map([['a', 'base'], ['b', '😀CAFÉ café'], ['c', 'café']])
  const source = (id: string) => {
    const documentKey = id === 'alias' ? 'a' : id
    const text = disk.get(documentKey)
    if (text === undefined) throw Error('Ausente')
    return { documentKey, text }
  }
  const session = createTabSession(async id => ({
    ...source(id), revision: id, encoding: 'UTF-8', bom: false, assumed: false, eol: 'none',
  }))
  const changed: string[] = []
  const revealed: number[] = []
  const reads: string[] = []
  const notices: string[] = []
  const broken = { missingModel: '', rejectedEdit: '' }
  const io = { inspect: async (id: string): Promise<SearchSource> => source(id) }
  const search = createSearchController({
    session, workspace: () => workspace,
    inspect: id => { reads.push(id); return io.inspect(id) },
    notice: message => notices.push(message),
    viewer: () => ({
      matches: (key, generation, text) => key !== broken.missingModel && session.tabs.some(t => t.key === key &&
        t.generation === generation && t.document.text === text),
      revealSearchHit: (_key, _generation, hit) => { revealed.push(hit.column); return true },
      applySearchEdits: (key, _generation, edits) => {
        if (key === broken.rejectedEdit) return false
        const doc = session.tabs.find(t => t.key === key)!.document
        let text = doc.text
        for (const e of edits) text = text.slice(0, e.start) + e.text + text.slice(e.end)
        doc.applyChanges(text, [], 1, 2)
        changed.push(key)
        return true
      },
    }),
  })
  const all = () => search.prepare({ kind: 'all', runId: search.run.value.id }, 'chá')
  const second = () => ({ kind: 'hit' as const, runId: search.run.value.id, documentKey: 'b', start: 7 })
  return { search, session, disk, changed, revealed, reads, io, file, notices, all, second, workspace, broken }
}

test('consulta usa o rascunho em outro projeto pelo alias e não abre os demais arquivos', async () => {
  const { session, file, search, reads } = setup()
  const a = (await session.open(file('a')))!
  a.document.applyChanges('café', [], 1, 2)
  await search.start(query)
  assert.deepEqual(search.run.value.groups.map(g => g.hits.length), [1, 2, 1])
  assert.ok(!reads.includes('a'))
  await search.start({ ...query, projectIndex: 1 })
  assert.deepEqual(search.run.value.groups.map(g => g.id), ['alias', 'c'])
  assert.deepEqual(session.tabs, [a])
})

test('cancelamento, nova consulta e troca de catálogo descartam leituras atrasadas', async () => {
  const { search, io } = setup()
  let release!: (source: SearchSource) => void
  let begin!: () => void
  const gate = new Promise<SearchSource>(resolve => { release = resolve })
  const started = new Promise<void>(resolve => { begin = resolve })
  const inspect = io.inspect
  io.inspect = () => { begin(); return gate }
  const pending = search.start(query)
  await started
  search.cancel()
  assert.equal(search.run.value.status, 'cancelled')
  io.inspect = inspect
  await search.start({ ...query, term: 'nada' })
  release({ documentKey: 'a', text: 'café' })
  await pending
  assert.equal(search.run.value.groups.length, 0)
  assert.equal(search.run.value.query?.term, 'nada')
  search.reset()
  assert.equal(search.run.value.query, null)
})

test('falha de leitura mantém navegação exata e exclusão individual, mas bloqueia lote', async () => {
  const { search, disk, all, second, revealed, session } = setup()
  disk.delete('c')
  await search.start(query)
  assert.equal(search.run.value.status, 'partial')
  all()
  assert.equal(search.preview.value, null)
  await search.navigate(second())
  assert.deepEqual(revealed, [8])
  search.prepare(second(), '')
  await search.confirm(search.preview.value!)
  assert.equal(session.activeTab?.document.text, '😀CAFÉ ')
  assert.equal(disk.get('b'), '😀CAFÉ café')
})

test('último destino divergente aborta antes da primeira edição e restaura a aba ativa', async () => {
  const { search, disk, session, file, changed, all } = setup()
  const a = await session.open(file('a'))
  await search.start(query)
  all()
  disk.set('c', 'outra versão café')
  await search.confirm(search.preview.value!)
  assert.deepEqual(changed, [])
  assert.deepEqual(session.tabs, [a])
  assert.equal(search.run.value.status, 'stale')
  assert.equal(search.applying.value, false)
})

test('editar o rascunho depois da prévia invalida a confirmação mesmo se o termo ainda existe', async () => {
  const { search, session, file, changed, all } = setup()
  const b = (await session.open(file('b')))!
  await search.start(query)
  all()
  const preview = search.preview.value!
  b.document.applyChanges('novo café', [], 1, 2)
  search.invalidateChanged()
  await search.confirm(preview)
  assert.deepEqual(changed, [])
  assert.equal(search.preview.value, null)
  assert.equal(search.run.value.status, 'stale')
})

test('prévia e confirmação dupla aplicam um lote por arquivo sem gravar', async () => {
  const { search, session, disk, changed, all } = setup()
  await search.start(query)
  all()
  const preview = search.preview.value!
  assert.equal(preview.occurrenceCount, 3)
  assert.equal(preview.fileCount, 2)
  assert.equal(session.tabs.length, 0)
  await Promise.all([search.confirm(preview), search.confirm(preview)])
  assert.deepEqual(changed, ['b', 'c'])
  assert.deepEqual(session.tabs.map(t => t.document.text), ['😀chá chá', 'chá'])
  assert.equal(disk.get('c'), 'café')
  assert.ok(session.tabs.every(t => t.document.dirty))
})

test('um resultado de arquivo fechado que mudou não seleciona a posição anterior', async () => {
  const { search, revealed, disk, second } = setup()
  await search.start(query)
  disk.set('b', 'outra linha\n😀CAFÉ café')
  await search.navigate(second())
  assert.deepEqual(revealed, [])
  assert.equal(search.run.value.status, 'stale')
})

test('pré-verificação recusa o lote antes de editar quando falta o último modelo', async () => {
  const { search, broken, session, all, changed } = setup()
  await search.start(query)
  all()
  broken.missingModel = 'c'
  await search.confirm(search.preview.value!)
  assert.deepEqual(changed, [])
  assert.equal(session.tabs.length, 0)
  assert.equal(search.run.value.status, 'stale')
})

test('falha inesperada no meio preserva a edição anterior e identifica o arquivo pendente', async () => {
  const { search, broken, session, all, notices } = setup()
  await search.start(query)
  all()
  broken.rejectedEdit = 'c'
  await search.confirm(search.preview.value!)
  assert.deepEqual(session.tabs.map(t => [t.key, t.document.text]), [['b', '😀chá chá']])
  assert.match(notices.at(-1)!, /b\/A.bas.*c\/A.bas/)
})

test('escolher o resultado seguinte durante leitura lenta só revela a seleção mais recente', async () => {
  const { search, second, revealed } = setup()
  await search.start(query)
  await Promise.all([search.navigate(second()), search.navigate({ ...second(), start: 2 })])
  assert.deepEqual(revealed, [3])
})

test('trocar o catálogo durante a leitura descarta o resultado sem reter o texto anterior', async () => {
  const { search, io } = setup()
  let release!: (source: SearchSource) => void
  io.inspect = () => new Promise(resolve => { release = resolve })
  const pending = search.start(query)
  search.reset()
  release({ documentKey: 'a', text: 'café' })
  await pending
  assert.equal(search.run.value.status, 'idle')
  assert.deepEqual(search.run.value.groups, [])
})
