import type { EditingWorkspaceApi, Project } from './workspace.ts'

export interface SearchQuery {
  term: string
  matchCase: boolean
  wholeWord: boolean
  projectIndex: number | null
}

export interface SearchHit {
  // Offsets UTF-16 no texto LF. O fim é exclusivo.
  start: number
  end: number
  line: number
  column: number
  matched: string
  preview: string
  // Offset UTF-16 dentro de preview.
  highlightStart: number
}

export interface SearchEdit {
  readonly start: number
  readonly end: number
  readonly text: string
}

export interface SearchEditPlan {
  // Ordem decrescente, com offsets relativos ao texto LF de entrada.
  readonly edits: readonly SearchEdit[]
  readonly after: string
}

export type SearchErrorCode =
  | 'invalid-term'
  | 'invalid-project-index'
  | 'invalid-replacement'
  | 'invalid-hit-range'
  | 'duplicate-hit'
  | 'overlapping-hits'
  | 'stale-hit'

export interface SearchSource {
  documentKey: string
  // Texto decodificado com as quebras originais.
  text: string
}

export const inspectSourceChannel = 'workspace:inspect-source'

export interface SearchWorkspaceApi extends EditingWorkspaceApi {
  inspectSource(id: string): Promise<SearchSource>
}

export interface SearchGroup {
  id: string
  documentKey: string
  path: string
  text: string
  generation: number | null
  editVersion: number | null
  hits: SearchHit[]
}

export interface SearchReadFailure {
  id: string
  message: string
}

export type SearchRunStatus = 'idle' | 'running' | 'complete' | 'partial' | 'cancelled' | 'stale'

export interface SearchRun {
  id: number
  query: SearchQuery | null
  groups: SearchGroup[]
  failures: SearchReadFailure[]
  progress: { processed: number; total: number }
  status: SearchRunStatus
}

export interface SearchHitTarget {
  readonly kind: 'hit'
  readonly runId: number
  readonly documentKey: string
  readonly start: number
}

export type SearchTarget = SearchHitTarget | { readonly kind: 'all'; readonly runId: number }

export interface SearchPreviewFile extends SearchEditPlan {
  readonly documentKey: string
  readonly path: string
  readonly before: string
}

export interface SearchPreview {
  readonly query: Readonly<SearchQuery>
  readonly target: SearchTarget
  readonly replacement: string
  readonly files: readonly SearchPreviewFile[]
  readonly occurrenceCount: number
  readonly fileCount: number
}

export interface SearchPanelProps {
  projects: readonly Project[]
  run: SearchRun
  locked: boolean
  preview: SearchPreview | null
}

export type SearchPanelEvents = {
  search: [query: SearchQuery]
  cancel: []
  navigate: [target: SearchHitTarget]
  'prepare-preview': [target: SearchTarget, replacement: string]
  'confirm-preview': [preview: SearchPreview]
  'cancel-preview': []
  close: []
}

export interface SearchViewerApi {
  revealSearchHit(documentKey: string, generation: number, hit: SearchHit): boolean
  applySearchEdits(documentKey: string, generation: number, edits: readonly SearchEdit[]): boolean
}
