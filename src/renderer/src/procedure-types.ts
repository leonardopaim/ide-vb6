import type { SourceKind } from '../../shared/workspace.ts'
import type { OpenTab } from './tab-session.ts'

export const GENERAL_OBJECT_ID = 'general'
export const DECLARATIONS_TARGET_ID = 'declarations'

// C1 — Scanner

export interface DocumentStamp {
  readonly key: string
  readonly generation: number
  readonly editVersion: number
}

export interface ProcedureInput {
  readonly stamp: DocumentStamp
  readonly kind: SourceKind
  /** Texto integral do DocumentState, normalizado em LF. */
  readonly text: string
}

/** Coordenadas do modelo, a partir de 1 e com colunas UTF-16. */
export interface ProcedurePosition {
  readonly lineNumber: number
  readonly column: number
}

export interface ProcedureRange {
  readonly start: ProcedurePosition
  readonly end: ProcedurePosition
}

/** Trecho físico contínuo. O offset e o comprimento são UTF-16 no texto lógico. */
export interface LogicalCodeSegment {
  readonly offset: number
  readonly length: number
  readonly position: ProcedurePosition
}

/** Uma instrução, com continuações unidas e separadores e comentários removidos. */
export interface LogicalCodeLine {
  readonly text: string
  readonly segments: readonly LogicalCodeSegment[]
  readonly range: ProcedureRange
}

export type ProcedureKind = 'sub' | 'function' | 'property-get' | 'property-let' | 'property-set'
export type ProcedureVisibility = 'implicit' | 'public' | 'private' | 'friend'

export interface ScannedProcedure {
  /** ID local ao índice, derivado da categoria e posição na origem. */
  readonly id: string
  /** Identificador completo, com a grafia e o sufixo de tipo da origem. */
  readonly name: string
  readonly kind: ProcedureKind
  readonly visibility: ProcedureVisibility
  readonly isStatic: boolean
  readonly namePosition: ProcedurePosition
  /** Intervalo inclusivo, da primeira palavra da assinatura ao fim da rotina. */
  readonly range: ProcedureRange
}

export interface ProcedureScan {
  readonly stamp: DocumentStamp
  readonly declarations: ProcedurePosition
  readonly codeLines: readonly LogicalCodeLine[]
  /** Limites inclusivos do bloco Begin/End do designer. */
  readonly designer: ProcedureRange | null
  readonly procedures: readonly ScannedProcedure[]
}

// C2 — Catálogo

export type ProcedureObjectKind = 'general' | 'root' | 'control' | 'menu' | 'with-events'

export interface ProcedureObject {
  readonly instanceName?: string
  readonly id: string
  readonly label: string
  readonly kind: ProcedureObjectKind
  readonly prefix: string | null
}

export interface IndexedProcedure extends ScannedProcedure {
  readonly objectId: string
  readonly label: string
}

export interface ProcedureIndex {
  readonly stamp: DocumentStamp
  readonly declarations: ProcedurePosition
  readonly objects: readonly ProcedureObject[]
  /** Ordem de origem para consulta por posição. */
  readonly procedures: readonly IndexedProcedure[]
}

export interface ProcedureContext {
  readonly objectId: string
  /** ID de rotina ou DECLARATIONS_TARGET_ID. */
  readonly procedureId: string
}

export type BuildProcedureIndex = (input: ProcedureInput, scan: ProcedureScan) => ProcedureIndex
export type ContextAt = (index: ProcedureIndex, position: ProcedurePosition) => ProcedureContext

// C3 — Barra

export interface ProcedureBarProps {
  readonly index: ProcedureIndex | null
  readonly context: ProcedureContext | null
  readonly locked: boolean
}

export interface ProcedureNavigationRequest {
  readonly stamp: DocumentStamp
  readonly targetId: string
}

export interface ProcedureBarEvents {
  navigate: [request: ProcedureNavigationRequest]
  cancel: []
}

export interface ProcedureBarMethods {
  openQuickList(): void
}

// C4 — Monaco

export interface CodeViewerProcedureProps {
  readonly locked: boolean
  readonly tabs: readonly OpenTab[]
  readonly activeKey?: string
}

export interface ProcedureCursorEvent {
  readonly stamp: DocumentStamp
  readonly position: ProcedurePosition
}

export interface CodeViewerProcedureEvents {
  'cursor-position': [event: ProcedureCursorEvent]
}

export interface CodeViewerProcedureMethods {
  revealProcedure(stamp: DocumentStamp, position: ProcedurePosition): boolean
}
