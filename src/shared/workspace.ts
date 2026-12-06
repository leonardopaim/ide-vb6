import type { SearchSource } from './search.ts'

export type SourceKind = 'Formulário' | 'Módulo' | 'Classe' | 'Controle' | 'Designer'

export interface SourceFile {
  id: string
  kind: SourceKind
  name: string
  path: string
}

export interface Project {
  build?: { id: string; revision: string }
  name: string
  path: string
  startup: boolean
  files: SourceFile[]
}

export interface WorkspaceIssue {
  path: string
  message: string
}

export interface Workspace {
  name: string
  path: string
  projects: Project[]
  issues: WorkspaceIssue[]
}

export interface VbText {
  text: string
  encoding: 'UTF-8' | 'UTF-16 LE' | 'UTF-16 BE' | 'Windows-1252'
}

export interface WorkspaceApi {
  openWorkspace(): Promise<Workspace | null>
  readSource(id: string): Promise<VbText>
}

export type Interpretation = 'UTF-8' | 'Windows-1252'
export type SourceEol = 'CRLF' | 'LF' | 'CR' | 'mixed' | 'none'

export interface SourceDocument extends VbText {
  documentKey: string
  bom: boolean
  assumed: boolean
  eol: SourceEol
  revision: string
}

export interface SaveRequest {
  id: string
  revision: string
  text: string
}

export interface SaveFailure {
  ok: false
  code: 'unrepresentable' | 'conflict' | 'forbidden' | 'invalid' | 'io'
  message: string
  line?: number
  column?: number
}

export type SaveResult =
  | { ok: true; revision: string; written: boolean; eol: SourceEol }
  | SaveFailure

export interface EditingWorkspaceApi extends WorkspaceApi {
  compilerPath(): Promise<string | null>
  chooseCompiler(): Promise<string | null>
  buildExe(id: string): Promise<string>
  readSource(id: string, interpretation?: Interpretation): Promise<SourceDocument>
  inspectSource(id: string): Promise<SearchSource>
  saveSource(request: SaveRequest): Promise<SaveResult>
  onCloseRequested(handler: (token: string) => void): () => void
  resolveClose(token: string, allow: boolean): Promise<void>
}
