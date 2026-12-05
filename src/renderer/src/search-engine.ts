import type { SearchEdit, SearchEditPlan, SearchErrorCode, SearchHit, SearchQuery } from '../../shared/search.ts'

const lineBreak = /[\r\n]/
const wordCharacter = '[\\p{L}\\p{M}\\p{N}_]'
const previewContext = 80

export class SearchError extends Error {
  readonly code: SearchErrorCode

  constructor(code: SearchErrorCode, message: string) {
    super(message)
    this.name = 'SearchError'
    this.code = code
  }
}

export function normalizeSearchText(text: string): string {
  return text.replace(/\r\n|\r/g, '\n')
}

// O controlador informa o total para validar o índice no catálogo ativo.
export function validateSearchQuery(query: SearchQuery, projectCount?: number): void {
  if (query.term.length === 0 || lineBreak.test(query.term)) {
    throw new SearchError('invalid-term', 'Informe um termo de busca em uma única linha.')
  }
  const index = query.projectIndex
  if (index !== null && (!Number.isSafeInteger(index) || index < 0 ||
      (projectCount !== undefined && index >= projectCount))) {
    throw new SearchError('invalid-project-index', 'O projeto selecionado não pertence ao catálogo atual.')
  }
}

function splitsSurrogatePair(text: string, offset: number): boolean {
  const left = text.charCodeAt(offset - 1)
  const right = text.charCodeAt(offset)
  return left >= 0xD800 && left <= 0xDBFF && right >= 0xDC00 && right <= 0xDFFF
}

function previewBounds(text: string, lineStart: number, start: number, end: number) {
  let previewStart = start
  let previewEnd = end
  for (let count = 0; count < previewContext && previewStart > lineStart; count++) {
    previewStart -= splitsSurrogatePair(text, previewStart - 1) ? 2 : 1
  }
  for (let count = 0; count < previewContext && previewEnd < text.length && text[previewEnd] !== '\n'; count++) {
    previewEnd += splitsSurrogatePair(text, previewEnd + 1) ? 2 : 1
  }
  return { previewStart, previewEnd }
}

export function findMatches(text: string, query: SearchQuery): SearchHit[] {
  validateSearchQuery(query)
  text = normalizeSearchText(text)
  if (query.term.length > text.length) return []

  const literal = query.term.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')
  const pattern = query.wholeWord
    ? `(?<!${wordCharacter})${literal}(?!${wordCharacter})`
    : literal
  const matcher = new RegExp(pattern, query.matchCase ? 'gu' : 'giu')

  const hits: SearchHit[] = []
  let line = 1
  let lineStart = 0
  let nextLineBreak = text.indexOf('\n')
  for (const match of text.matchAll(matcher)) {
    const start = match.index
    const matched = match[0]
    const end = start + matched.length
    while (nextLineBreak !== -1 && nextLineBreak < start) {
      line++
      lineStart = nextLineBreak + 1
      nextLineBreak = text.indexOf('\n', lineStart)
    }

    const { previewStart, previewEnd } = previewBounds(text, lineStart, start, end)
    hits.push({
      start,
      end,
      line,
      column: start - lineStart + 1,
      matched,
      preview: text.slice(previewStart, previewEnd),
      highlightStart: start - previewStart,
    })
  }
  return hits
}

export function planEdits(text: string, hits: readonly SearchHit[], replacement: string): SearchEditPlan {
  if (lineBreak.test(replacement)) {
    throw new SearchError('invalid-replacement', 'Informe um texto de reposição em uma única linha.')
  }
  text = normalizeSearchText(text)
  const ordered = [...hits].sort((left, right) => left.start - right.start)

  let previous: SearchHit | undefined
  for (const hit of ordered) {
    const { start, end, matched } = hit
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > text.length ||
        start >= end || splitsSurrogatePair(text, start) || splitsSurrogatePair(text, end) || lineBreak.test(matched)) {
      throw new SearchError('invalid-hit-range', 'A ocorrência tem um intervalo inválido.')
    }
    if (previous && start < previous.end) {
      if (start === previous.start && end === previous.end) {
        throw new SearchError('duplicate-hit', 'O plano contém uma ocorrência duplicada.')
      }
      throw new SearchError('overlapping-hits', 'O plano contém ocorrências sobrepostas.')
    }
    if (text.slice(start, end) !== matched) {
      throw new SearchError('stale-hit', 'O texto da ocorrência mudou. Atualize a busca.')
    }
    previous = hit
  }

  const edits: SearchEdit[] = []
  const parts: string[] = []
  let offset = 0
  for (const { start, end, matched } of ordered) {
    if (matched === replacement) continue
    edits.push({ start, end, text: replacement })
    parts.push(text.slice(offset, start), replacement)
    offset = end
  }
  if (edits.length === 0) return { edits, after: text }
  parts.push(text.slice(offset))
  return { edits: edits.reverse(), after: parts.join('') }
}
