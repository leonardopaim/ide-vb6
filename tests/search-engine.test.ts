import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SearchHit, SearchQuery } from '../src/shared/search.ts'
import { findMatches, normalizeSearchText, planEdits, validateSearchQuery } from '../src/renderer/src/search-engine.ts'

function query(term: string, options: Partial<Omit<SearchQuery, 'term'>> = {}): SearchQuery {
  return { term, matchCase: false, wholeWord: false, projectIndex: null, ...options }
}

test('palavra inteira distingue acentos, caixa e partes de identificadores VB6', () => {
  const text = 'Preço PREÇO Preco meuPreço Preço_2'
  assert.deepEqual(findMatches(text, query('preço', { wholeWord: true })).map((hit) => hit.matched), ['Preço', 'PREÇO'])
  assert.equal(findMatches(text, query('preço', { wholeWord: true, matchCase: true })).length, 0)
  assert.equal(findMatches(text, query('Preço', { matchCase: true })).length, 3)
})

test('palavra inteira considera letras, marcas, números Unicode e sublinhado nas duas pontas', () => {
  const text = 'éx xé \u0301x x\u0301 Ⅷx xⅧ _x x_ 𐐀x x𐐀 😀x x😀'
  const hits = findMatches(text, query('x', { wholeWord: true }))
  assert.deepEqual(hits.map((hit) => hit.start), [text.lastIndexOf('😀x') + 2, text.lastIndexOf('x😀')])
  assert.deepEqual(findMatches('xaa aa aa', query('aa aa', { wholeWord: true })).map((hit) => hit.start), [4])
})

test('comparação Unicode preserva os offsets e a grafia depois de caracteres com caixa especial', () => {
  const text = 'İ😀 𐐀 𐐨 Σ ς'
  assert.deepEqual(findMatches(text, query('𐐨')).map(({ start, end, matched }) => [start, end, matched]), [
    [4, 6, '𐐀'], [7, 9, '𐐨'],
  ])
  assert.deepEqual(findMatches(text, query('σ')).map((hit) => hit.matched), ['Σ', 'ς'])
  assert.deepEqual(findMatches('A\u0301 Á', query('á')).map((hit) => hit.start), [3])
})

test('normaliza CRLF, CR e LF e entrega a linha, coluna e destaque em UTF-16', () => {
  const raw = 'a\r\n😀x x\rb\nx\n'
  assert.equal(normalizeSearchText(raw), 'a\n😀x x\nb\nx\n')
  const hits = findMatches(raw, query('x'))
  assert.deepEqual(hits, [
    { start: 4, end: 5, line: 2, column: 3, matched: 'x', preview: '😀x x', highlightStart: 2 },
    { start: 6, end: 7, line: 2, column: 5, matched: 'x', preview: '😀x x', highlightStart: 4 },
    { start: 10, end: 11, line: 4, column: 1, matched: 'x', preview: 'x', highlightStart: 0 },
  ])
})

test('trecho limita o contexto a 80 pontos de código de cada lado e preserva pares substitutos', () => {
  const context = '😀'.repeat(80)
  const [hit] = findMatches(`linha anterior\n😀${context}alvo${context}😀\nlinha seguinte`, query('alvo'))
  assert.equal(hit.preview, `${context}alvo${context}`)
  assert.equal(hit.highlightStart, 160)
  assert.equal(hit.preview.slice(hit.highlightStart, hit.highlightStart + hit.matched.length), 'alvo')
  assert.equal(findMatches('alvo\noutro trecho', query('alvo'))[0].preview, 'alvo')
})

test('espaços e metacaracteres são literais', () => {
  for (const term of [' ', '.', '[x]', '\\', '.*+?^${}()|[]\\']) {
    assert.deepEqual(findMatches(`a${term}b`, query(term)).map((hit) => [hit.start, hit.matched]), [[1, term]])
  }
  assert.deepEqual(findMatches('axb', query('.')), [])
})

test('recusa termo vazio, multilinha e índice de projeto inválido', () => {
  for (const term of ['', 'a\nb', 'a\rb', 'a\r\nb']) {
    assert.throws(() => findMatches('a\nb', query(term)), { code: 'invalid-term' })
  }
  for (const projectIndex of [-1, 0.5, NaN, Infinity]) {
    assert.throws(() => findMatches('a', query('a', { projectIndex })), { code: 'invalid-project-index' })
  }
  assert.throws(() => validateSearchQuery(query('a', { projectIndex: 2 }), 2), { code: 'invalid-project-index' })
  assert.doesNotThrow(() => validateSearchQuery(query('a', { projectIndex: 1 }), 2))
  assert.doesNotThrow(() => validateSearchQuery(query(' '), 0))
})

test('busca não sobreposta permite repor por $1, excluir ou inserir o próprio termo literalmente', () => {
  const text = 'aaa'
  const hits = findMatches(text, query('aa'))
  assert.equal(hits.length, 1)
  assert.deepEqual(planEdits(text, hits, '$1'), { edits: [{ start: 0, end: 2, text: '$1' }], after: '$1a' })
  assert.equal(planEdits(text, hits, '').after, 'a')
  assert.equal(planEdits(text, hits, 'aaaa').after, 'aaaaa')
  assert.equal(text, 'aaa')
})

test('plano retorna edições decrescentes e omite trocas idênticas sem alterar os alvos', () => {
  const text = 'x X\nX'
  const hits = Object.freeze(findMatches(text, query('x')).reverse().map((hit) => Object.freeze(hit)))
  assert.deepEqual(planEdits(text, hits, 'x'), {
    edits: [{ start: 4, end: 5, text: 'x' }, { start: 2, end: 3, text: 'x' }],
    after: 'x x\nx',
  })
  assert.deepEqual(hits.map((hit) => hit.start), [4, 2, 0])
  assert.equal(text, 'x X\nX')
  assert.deepEqual(planEdits('xx', findMatches('xx', query('x')), 'x'), { edits: [], after: 'xx' })
})

test('plano mantém as posições relativas ao texto LF e aceita alvos adjacentes', () => {
  const text = 'aa\r\nx\rx'
  assert.deepEqual(planEdits(text, findMatches(text, query('a')), '$&'), {
    edits: [{ start: 1, end: 2, text: '$&' }, { start: 0, end: 1, text: '$&' }],
    after: '$&$&\nx\nx',
  })
  assert.equal(text, 'aa\r\nx\rx')
})

test('plano rejeita o lote inteiro por duplicata, sobreposição, intervalo inválido ou texto divergente', () => {
  const text = 'aaaa'
  const [first, second] = findMatches(text, query('aa'))
  const invalid: [hits: SearchHit[], code: string][] = [
    [[first, second, second], 'duplicate-hit'],
    [[first, { ...second, start: 1, end: 3 }], 'overlapping-hits'],
    [[{ ...first, matched: 'AA' }, second], 'stale-hit'],
    [[first, { ...second, end: 5 }], 'invalid-hit-range'],
    [[first, { ...second, start: -1 }], 'invalid-hit-range'],
    [[first, { ...second, start: 2.5 }], 'invalid-hit-range'],
    [[first, { ...second, end: 2 }], 'invalid-hit-range'],
  ]
  for (const [hits, code] of invalid) {
    const originalHits = structuredClone(hits)
    assert.throws(() => planEdits(text, hits, 'aa'), { code })
    assert.deepEqual(hits, originalHits)
    assert.equal(text, 'aaaa')
  }
  assert.throws(() => planEdits('😀', [{ ...first, end: 1, matched: '\ud83d' }], ''), { code: 'invalid-hit-range' })
  assert.throws(() => planEdits('a\na', [{ ...first, end: 3, matched: 'a\na' }], ''), { code: 'invalid-hit-range' })
  assert.throws(() => planEdits('axaa', [first, second], 'b'), { code: 'stale-hit' })
})

test('plano recusa reposição com CR, LF ou CRLF mesmo sem alvos', () => {
  for (const replacement of ['a\rb', 'a\nb', 'a\r\nb']) {
    assert.throws(() => planEdits('aa', [], replacement), { code: 'invalid-replacement' })
  }
})
