import type {
  SearchEdit, SearchGroup, SearchHit, SearchHitTarget, SearchPreview, SearchQuery, SearchRun, SearchTarget,
} from '../../shared/search.ts'

export const searchPageSize = 100
const lineBreak = /[\r\n]/

// A página é global. Um grupo que cruza o limite reaparece com seu caminho na página seguinte.
function pageGroups<Group, Entry>(
  groups: readonly Group[], entriesOf: (group: Group) => readonly Entry[], page: number, reverse = false,
): { group: Group; entries: Entry[] }[] {
  let skip = page * searchPageSize
  let remaining = searchPageSize
  const visible: { group: Group; entries: Entry[] }[] = []

  for (const group of groups) {
    const entries = entriesOf(group)
    if (skip >= entries.length) {
      skip -= entries.length
      continue
    }

    const count = Math.min(remaining, entries.length - skip)
    const visibleEntries = reverse
      ? entries.slice(entries.length - skip - count, entries.length - skip).reverse()
      : entries.slice(skip, skip + count)
    visible.push({ group, entries: visibleEntries })
    remaining -= count
    if (remaining === 0) break
    skip = 0
  }
  return visible
}

export function resultTotals(run: SearchRun): { files: number; occurrences: number } {
  let files = 0
  let occurrences = 0
  for (const { hits } of run.groups) {
    if (hits.length > 0) files++
    occurrences += hits.length
  }
  return { files, occurrences }
}

export function resultPage(run: SearchRun, page: number) {
  return pageGroups(run.groups, (group) => group.hits, page)
}

export function highlightParts(hit: SearchHit): { before: string; match: string; after: string } {
  const end = hit.highlightStart + hit.matched.length
  return {
    before: hit.preview.slice(0, hit.highlightStart),
    match: hit.preview.slice(hit.highlightStart, end),
    after: hit.preview.slice(end),
  }
}

export function hitTarget(run: SearchRun, group: SearchGroup, hit: SearchHit): SearchHitTarget {
  return { kind: 'hit', runId: run.id, documentKey: group.documentKey, start: hit.start }
}

export function allTarget(run: SearchRun): SearchTarget {
  return { kind: 'all', runId: run.id }
}

export function sameSearchQuery(left: Readonly<SearchQuery> | null, right: Readonly<SearchQuery>): boolean {
  return left?.term === right.term && left.projectIndex === right.projectIndex &&
    left.matchCase === right.matchCase && left.wholeWord === right.wholeWord
}

function unresolvedReason(run: SearchRun, query: SearchQuery): string | null {
  if (run.status === 'idle') return 'Faça uma pesquisa primeiro.'
  if (run.status === 'running') return 'Aguarde o fim da pesquisa.'
  if (run.status === 'stale') return 'Os resultados estão desatualizados. Pesquise novamente.'
  if (!sameSearchQuery(run.query, query)) return 'Pesquise com os critérios atuais para usar os resultados.'
  return null
}

export function resultActions(run: SearchRun, query: SearchQuery, replacement: string, locked: boolean) {
  const unavailable = locked ? 'Aguarde a operação em andamento.' : unresolvedReason(run, query)
  const invalidReplacement = lineBreak.test(replacement)
  const canNavigate = unavailable === null
  const canReplaceOne = canNavigate && !invalidReplacement

  let replaceAllReason = unavailable
  if (!replaceAllReason) {
    if (run.status === 'partial') replaceAllReason = 'A pesquisa ficou incompleta. Pesquise novamente.'
    else if (run.status === 'cancelled') replaceAllReason = 'A pesquisa foi cancelada. Pesquise novamente.'
    else if (invalidReplacement) replaceAllReason = 'Informe uma reposição em uma única linha.'
    else if (!run.groups.some(({ hits }) => hits.some((hit) => hit.matched !== replacement))) {
      replaceAllReason = run.groups.some(({ hits }) => hits.length > 0)
        ? 'A reposição não produz alteração nas ocorrências.'
        : 'Nenhuma ocorrência para substituir.'
    }
  }
  return { canNavigate, canReplaceOne, replaceAllReason }
}

export function previewStillApplies(
  preview: SearchPreview, run: SearchRun, query: SearchQuery, replacement: string,
): boolean {
  const { target } = preview
  if (preview.replacement !== replacement || lineBreak.test(replacement) || target.runId !== run.id ||
      !sameSearchQuery(preview.query, query) || unresolvedReason(run, query) !== null) return false

  if (target.kind === 'all') return resultActions(run, query, replacement, false).replaceAllReason === null
  const group = run.groups.find(({ documentKey }) => documentKey === target.documentKey)
  return group?.hits.some((hit) => hit.start === target.start && hit.matched !== replacement) ?? false
}

function editSnippet(text: string, edit: SearchEdit) {
  // Recorte apenas o contexto da linha, respeitando pares substitutos nas bordas.
  let leftStart = Math.max(0, edit.start - 80)
  let rightEnd = Math.min(text.length, edit.end + 80)
  if ((text.codePointAt(leftStart - 1) ?? 0) > 0xFFFF) leftStart++
  if ((text.codePointAt(rightEnd - 1) ?? 0) > 0xFFFF) rightEnd--
  const left = text.slice(leftStart, edit.start)
  const before = left.slice(left.lastIndexOf('\n') + 1)
  const after = text.slice(edit.end, rightEnd).split('\n', 1)[0]
  return {
    start: edit.start,
    before: before + text.slice(edit.start, edit.end) + after,
    after: before + edit.text + after,
  }
}

export function previewPage(preview: SearchPreview, page: number) {
  // O motor entrega os intervalos em ordem decrescente para a aplicação.
  return pageGroups(preview.files, (file) => file.edits, page, true).map(({ group, entries }) => ({
    group,
    entries: entries.map((edit) => editSnippet(group.before, edit)),
  }))
}
