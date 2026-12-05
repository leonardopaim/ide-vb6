import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SaveFailure, SourceDocument } from '../src/shared/workspace.ts'
import { encodeSource, decodeSource } from '../src/main/source-format.ts'
import { confirmDraftDeparture, DocumentState } from '../src/renderer/src/document-state.ts'

function openDocument(text: string): DocumentState {
  const source: SourceDocument = { ...decodeSource(Buffer.from(text)), revision: 'r1', documentKey: 'doc' }
  return new DocumentState('component', source)
}

function change(startLineNumber: number, endLineNumber: number, text: string) {
  return { range: { startLineNumber, endLineNumber }, text }
}

test('desfazer até a base desativa o salvamento e refazer restaura o rascunho', () => {
  const draft = openDocument('A\r\nB')
  assert.equal(draft.text, 'A\nB')
  assert.equal(draft.dirty, false)
  assert.equal(draft.beginSave(), undefined)

  draft.applyChanges('A\nBeta', [change(2, 2, 'eta')], 1, 2)
  assert.equal(draft.dirty, true)
  draft.applyChanges('A\nB', [change(2, 2, '')], 2, 1, true)
  assert.equal(draft.dirty, false)
  assert.equal(draft.beginSave(), undefined)
  draft.applyChanges('A\nBeta', [change(2, 2, 'eta')], 1, 2, true)
  assert.equal(draft.rawText, 'A\r\nBeta')
  assert.equal(draft.dirty, true)
})

test('uma gravação confirma somente o texto enviado e o segundo comando não inicia em paralelo', () => {
  const draft = openDocument('A\r\nB')
  draft.applyChanges('A\nBeta', [change(2, 2, 'eta')], 1, 2)
  const attempt = draft.beginSave()!
  assert.deepEqual(attempt.request, { id: 'component', revision: 'r1', text: 'A\r\nBeta' })
  assert.equal(draft.saving, true)
  assert.equal(draft.beginSave(), undefined)

  draft.applyChanges('A\nBeta\nC', [change(2, 2, '\nC')], 2, 3)
  draft.finishSave(attempt, { ok: true, revision: 'r2', written: true, eol: 'CRLF' })
  assert.equal(draft.saving, false)
  assert.equal(draft.dirty, true)
  assert.equal(draft.rawText, 'A\r\nBeta\r\nC')
  draft.applyChanges('A\nBeta', [change(2, 3, '')], 3, 2, true)
  assert.equal(draft.dirty, false)
  draft.applyChanges('A\nBeta\nC', [change(2, 2, '\nC')], 2, 3, true)
  assert.deepEqual(draft.beginSave()?.request, { id: 'component', revision: 'r2', text: 'A\r\nBeta\r\nC' })
})

test('falha de gravação ou cancelamento da saída conserva o texto e permite tentar novamente', async () => {
  const draft = openDocument('A')
  draft.applyChanges('AB', [change(1, 1, 'B')], 1, 2)
  const failure: SaveFailure = { ok: false, code: 'io', message: 'Acesso negado.' }
  let attempts = 0
  const save = async () => {
    attempts++
    draft.finishSave(draft.beginSave()!, failure)
    return false
  }

  assert.deepEqual(await confirmDraftDeparture(draft, async () => 'cancel', save), { outcome: 'cancel' })
  assert.equal(attempts, 0)
  assert.deepEqual(await confirmDraftDeparture(draft, async () => 'save', save), { outcome: 'cancel' })
  assert.equal(attempts, 1)
  assert.equal(draft.saving, false)
  assert.equal(draft.failure, failure)
  assert.equal(draft.rawText, 'AB')
  assert.equal(draft.dirty, true)

  assert.deepEqual(await confirmDraftDeparture(draft, async () => 'discard', save), { outcome: 'allow', version: 1 })
  assert.equal(draft.rawText, 'AB')
  assert.deepEqual(draft.beginSave()?.request, { id: 'component', revision: 'r1', text: 'AB' })
})

test('salvar na saída inclui a edição feita durante o diálogo e protege a edição feita durante a gravação', async () => {
  const draft = openDocument('A')
  draft.applyChanges('AB', [change(1, 1, 'B')], 1, 2)
  const departure = await confirmDraftDeparture(draft, async () => {
    draft.applyChanges('ABC', [change(1, 1, 'C')], 2, 3)
    return 'save'
  }, async () => {
    const attempt = draft.beginSave()!
    assert.equal(attempt.request.text, 'ABC')
    draft.applyChanges('ABCD', [change(1, 1, 'D')], 3, 4)
    draft.finishSave(attempt, { ok: true, revision: 'r2', written: true, eol: 'none' })
    return true
  })
  assert.deepEqual(departure, { outcome: 'edited-during-save' })
  assert.equal(draft.rawText, 'ABCD')
  assert.equal(draft.dirty, true)
})

test('quebras mistas e quebra final sobrevivem a edição simultânea, desfazer agrupado e refazer', () => {
  const original = 'A\r\nB\nC\rD\n'
  const draft = openDocument(original)
  draft.applyChanges('A\nX\nB\nC\nY\nD\n', [change(1, 1, '\nX'), change(3, 3, '\nY')], 1, 2)
  draft.applyChanges('A\nX\nB\nC\nY\nD!\n', [change(6, 6, '!')], 2, 3)
  const edited = 'A\nX\r\nB\nC\nY\rD!\n'
  const format = decodeSource(Buffer.from(original)).format
  assert.deepEqual(encodeSource(draft.rawText, format), Buffer.from(edited))
  assert.equal(draft.eol, 'mixed')

  draft.applyChanges('A\nB\nC\nD\n', [], 3, 1, true)
  assert.deepEqual(encodeSource(draft.rawText, format), Buffer.from(original))
  assert.equal(draft.dirty, false)
  draft.applyChanges('A\nX\nB\nC\nY\nD!\n', [], 1, 3, true)
  assert.deepEqual(encodeSource(draft.rawText, format), Buffer.from(edited))
})

test('substituição de linhas usa a quebra preferida e desfazer recupera separadores removidos', () => {
  const draft = openDocument('A\rB\r\nC\n')
  draft.applyChanges('A\nx\ny\nC\n', [change(1, 3, '\nx\ny\n')], 1, 2)
  assert.equal(draft.rawText, 'A\rx\ry\rC\n')
  draft.applyChanges('A\nB\nC\n', [change(1, 4, '\nB\n')], 2, 1, true)
  assert.equal(draft.rawText, 'A\rB\r\nC\n')
})

test('dois separadores adjacentes continuam sendo duas quebras quando o texto entre CR e LF é apagado', () => {
  const draft = openDocument('A\rB\nC')
  draft.applyChanges('A\n\nC', [change(2, 2, '')], 1, 2)
  assert.equal(draft.rawText, 'A\r\r\nC')
  const reopened = openDocument(draft.rawText)
  assert.equal(reopened.text, draft.text)
  draft.applyChanges('A\nB\nC', [change(2, 2, 'B')], 2, 1, true)
  assert.equal(draft.rawText, 'A\rB\nC')
})

test('o U+FEFF inicial do corpo permanece no payload entre a assinatura física e o texto', () => {
  const bytes = Buffer.from('\uFEFF\uFEFFAttribute VB_Name = "M"\r\n', 'utf8')
  const decoded = decodeSource(bytes)
  const draft = new DocumentState('component', { ...decoded, revision: 'r1', documentKey: 'doc' })
  assert.equal(draft.text.charAt(0), '\uFEFF')
  draft.applyChanges('\uFEFFAttribute VB_Name = "N"\n', [change(1, 1, 'N')], 1, 2)
  assert.deepEqual(encodeSource(draft.beginSave()!.request.text, decoded.format), Buffer.from('\uFEFF\uFEFFAttribute VB_Name = "N"\r\n'))
})
