import type { editor } from 'monaco-editor'
import type { Workspace } from '../../shared/workspace.ts'
import type {
  DocumentStamp, ProcedureKind, ProcedurePosition, ProcedureRange, ProcedureVisibility,
} from './procedure-types.ts'

// C1 — Declarações e nome sob o cursor.

export interface DefinitionName {
  readonly name: string
  readonly qualifier?: string
}

export interface DefinitionSymbol extends DefinitionName {
  /** Intervalo físico do nome, com fim exclusivo e sem o qualificador. */
  readonly range: ProcedureRange
}

export type DefinitionKind = ProcedureKind | 'parameter' | 'variable' | 'constant' |
  'type' | 'field' | 'enum' | 'enum-member' | 'component'

export interface DefinitionContainer {
  readonly id: string
  readonly name: string
  readonly kind: 'procedure' | 'type' | 'enum'
}

export interface DefinitionDeclaration {
  /** ID único no índice do documento, derivado da espécie e da posição. */
  readonly id: string
  readonly name: string
  readonly kind: DefinitionKind
  readonly position: ProcedurePosition
  readonly visibility: ProcedureVisibility
  readonly container: DefinitionContainer | null
  /** Intervalo inclusivo da rotina para parâmetros e declarações locais. */
  readonly scope?: ProcedureRange
  /** Nome original após As ou As New, se explícito. */
  readonly declaredType?: DefinitionName
}

// C2 — Pedido, candidatos e resultado da consulta.

export type DefinitionScope = { readonly kind: 'active' } | { readonly kind: 'all' } |
  { readonly kind: 'project'; readonly projectIndex: number }

export interface DefinitionRequest {
  readonly id: number
  /** A identidade é a instância do catálogo ativo. */
  readonly catalog: Workspace
  readonly scope: DefinitionScope
  readonly symbol: DefinitionSymbol
  readonly stamp: DocumentStamp
}

export type DefinitionDestination = { readonly kind: 'open'; readonly stamp: DocumentStamp } |
  { readonly kind: 'closed'; readonly text: string }

export interface DefinitionCandidate {
  readonly id: string
  readonly requestId: number
  readonly declarationId: string
  readonly documentKey: string
  readonly sourceIds: readonly string[]
  readonly projectIndexes: readonly number[]
  readonly fileName: string
  readonly name: string
  readonly kind: DefinitionKind
  readonly position: ProcedurePosition
  /** O texto de um destino fechado é o instantâneo lógico em LF. */
  readonly destination: DefinitionDestination
}

export interface DefinitionFailure {
  readonly sourceId: string
  readonly fileName: string
  readonly message: string
}

export interface DefinitionResult {
  readonly requestId: number
  readonly status: 'complete' | 'partial' | 'cancelled'
  readonly candidates: readonly DefinitionCandidate[]
  readonly failures: readonly DefinitionFailure[]
}

// C3 — Origem e histórico de saltos.

export interface DefinitionOrigin {
  readonly stamp: DocumentStamp
  readonly catalog: Workspace
  /** Visão independente, capturada antes da mudança do cursor ou da aba. */
  readonly viewState: editor.ICodeEditorViewState
  readonly position: ProcedurePosition
}

export interface DefinitionHistory {
  push(origin: DefinitionOrigin): void
  peekValid(isValid: (origin: DefinitionOrigin) => boolean): DefinitionOrigin | undefined
  confirm(origin: DefinitionOrigin): boolean
  clear(): void
}

// C4 — Controlador, adaptador do editor e lista de candidatos.

export type DefinitionListCandidate = Omit<DefinitionCandidate, 'destination'>

export interface DefinitionChoice {
  readonly requestId: number
  readonly candidateId: string
}

export interface DefinitionListProps {
  readonly candidates: readonly DefinitionListCandidate[]
}

export interface DefinitionListEvents {
  choose: [choice: DefinitionChoice]
  cancel: []
}

export interface DefinitionViewer {
  captureDefinitionOrigin(catalog: Workspace): DefinitionOrigin | null
  revealDefinition(stamp: DocumentStamp, position: ProcedurePosition): boolean
  restoreDefinitionOrigin(origin: DefinitionOrigin): boolean
}

export interface DefinitionController {
  goToDefinition(scope: DefinitionScope): Promise<void>
  choose(choice: DefinitionChoice): Promise<void>
  cancel(): void
  back(): Promise<void>
  reset(): void
}
