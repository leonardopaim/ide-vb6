import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SearchGroup, SearchPreview, SearchQuery, SearchRun } from '../src/shared/search.ts'
import { findMatches, planEdits } from '../src/renderer/src/search-engine.ts'
import {
  allTarget, hitTarget, highlightParts, previewPage, previewStillApplies, resultActions,
  resultPage, resultTotals,
} from '../src/renderer/src/search-presentation.ts'

const query: SearchQuery = { term: 'x', projectIndex: null, matchCase: false, wholeWord: false }

function group(documentKey: string, path: string, text: string): SearchGroup {
  return { id: documentKey, documentKey, path, text, generation: null, editVersion: null, hits: findMatches(text, query) }
}

function runWith(status: SearchRun['status'], groups = [group('a', 'A/Comum.bas', '😀x x')]): SearchRun {
  return {
    id: 17, query, groups, status, progress: { processed: 2, total: 2 },
    failures: status === 'partial' ? [{ id: 'b', message: 'Falha de leitura' }] : [],
  }
}

test('preserva caminhos de homônimos, repete o grupo na continuação e mantém o total global', () => {
  const run = runWith('complete', [
    group('a', 'A/Comum.bas', 'x'),
    group('b', 'B/Comum.bas', 'x\n'.repeat(100)),
  ])
  assert.deepEqual(resultTotals(run), { files: 2, occurrences: 101 })
  const first = resultPage(run, 0)
  const second = resultPage(run, 1)
  assert.deepEqual(first.map(({ group, entries }) => [group.path, entries.length]), [
    ['A/Comum.bas', 1], ['B/Comum.bas', 99],
  ])
  assert.deepEqual(second.map(({ group, entries }) => [group.path, entries[0].line, entries.length]), [
    ['B/Comum.bas', 100, 1],
  ])
  assert.deepEqual(resultPage(run, 2), [])
})

test('destaca apenas a ocorrência indicada pelo offset UTF-16 e preserva marcação literal', () => {
  const [first, second] = findMatches('😀<b>x x</b>&', query)
  assert.deepEqual(highlightParts(first), { before: '😀<b>', match: 'x', after: ' x</b>&' })
  assert.deepEqual(highlightParts(second), { before: '😀<b>x ', match: 'x', after: '</b>&' })
})

test('identifica alvos pela execução, chave do documento e início absoluto', () => {
  const run = runWith('complete')
  assert.deepEqual(hitTarget(run, run.groups[0], run.groups[0].hits[1]), {
    kind: 'hit', runId: 17, documentKey: 'a', start: 4,
  })
  assert.deepEqual(allTarget(run), { kind: 'all', runId: 17 })
})

test('consultas parcial e cancelada permitem um alvo conhecido e explicam o bloqueio do lote', () => {
  for (const [status, reason] of [['partial', /incompleta/], ['cancelled', /cancelada/]] as const) {
    const actions = resultActions(runWith(status), query, 'y', false)
    assert.equal(actions.canNavigate, true)
    assert.equal(actions.canReplaceOne, true)
    assert.match(actions.replaceAllReason ?? '', reason)
  }
})

test('restringe comandos quando a consulta muda, a execução está bloqueada ou os resultados vencem', () => {
  const run = runWith('complete')
  for (const status of ['idle', 'running', 'stale'] as const) {
    const actions = resultActions(runWith(status), query, '', false)
    assert.equal(actions.canNavigate, false)
    assert.equal(actions.canReplaceOne, false)
    assert.ok(actions.replaceAllReason)
  }
  for (const changed of [{ term: ' x' }, { matchCase: true }, { wholeWord: true }, { projectIndex: 0 }]) {
    const actions = resultActions(run, { ...query, ...changed }, '', false)
    assert.equal(actions.canNavigate, false)
    assert.equal(actions.canReplaceOne, false)
    assert.ok(actions.replaceAllReason)
  }
  const locked = resultActions(run, query, '', true)
  assert.equal(locked.canNavigate, false)
  assert.equal(locked.canReplaceOne, false)
  assert.ok(locked.replaceAllReason)
})

test('lote exige alterações reais e aceita exclusão com reposição vazia', () => {
  const run = runWith('complete')
  assert.equal(resultActions(run, query, '', false).replaceAllReason, null)
  assert.match(resultActions(run, query, 'x', false).replaceAllReason ?? '', /alteração/)
  assert.match(resultActions(run, query, 'y\nz', false).replaceAllReason ?? '', /linha/)
  assert.match(resultActions(runWith('complete', []), query, '', false).replaceAllReason ?? '', /ocorrência/)
  const mixedCase = runWith('complete', [group('a', 'A/Comum.bas', 'x X')])
  assert.equal(resultActions(mixedCase, query, 'x', false).replaceAllReason, null)
})

test('prévia de exclusão mostra cada trecho literal na ordem do arquivo e mantém o total do lote', () => {
  const text = '😀x &<b>\n' + 'x\n'.repeat(100)
  const source = group('a', 'A/Comum.bas', text)
  const file = { documentKey: source.documentKey, path: source.path, before: text, ...planEdits(text, source.hits, '') }
  const preview: SearchPreview = {
    query, target: { kind: 'all', runId: 17 }, replacement: '', files: [file], occurrenceCount: 101, fileCount: 1,
  }
  const first = previewPage(preview, 0)
  const last = previewPage(preview, 1)
  assert.equal(first[0].entries.length, 100)
  assert.deepEqual(first[0].entries[0], { start: 2, before: '😀x &<b>', after: '😀 &<b>' })
  assert.equal(last[0].group.path, 'A/Comum.bas')
  assert.deepEqual(last[0].entries, [{ start: text.length - 2, before: 'x', after: '' }])
  assert.equal(preview.occurrenceCount, 101)
  assert.deepEqual(previewPage(preview, 2), [])
})

test('confirma somente a prévia vinculada à consulta, execução, alvo e reposição atuais', () => {
  const run = runWith('partial')
  const source = run.groups[0]
  const file = {
    documentKey: source.documentKey, path: source.path, before: source.text,
    ...planEdits(source.text, [source.hits[1]], ''),
  }
  const preview: SearchPreview = {
    query, target: { kind: 'hit', runId: 17, documentKey: 'a', start: 4 }, replacement: '',
    files: [file], occurrenceCount: 1, fileCount: 1,
  }
  assert.equal(previewStillApplies(preview, run, query, ''), true)
  assert.equal(previewStillApplies(preview, run, query, ' '), false)
  assert.equal(previewStillApplies(preview, run, { ...query, term: ' x' }, ''), false)
  assert.equal(previewStillApplies(preview, { ...run, id: 18 }, query, ''), false)
  assert.equal(previewStillApplies(preview, { ...run, status: 'stale' }, query, ''), false)
  assert.equal(previewStillApplies(preview, { ...run, groups: [] }, query, ''), false)
  assert.equal(previewStillApplies({ ...preview, target: { kind: 'all', runId: 17 } }, run, query, ''), false)
})
