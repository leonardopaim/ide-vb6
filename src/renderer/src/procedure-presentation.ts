import { DECLARATIONS_TARGET_ID, GENERAL_OBJECT_ID } from './procedure-types.ts'
import type { IndexedProcedure, ProcedureIndex, ProcedureKind, ProcedureObject } from './procedure-types.ts'

interface ProcedureOption {
  id: string
  label: string
  fullName: string
}

export interface QuickProcedure extends ProcedureOption {
  searchLabel: string
  objectLabel: string
  kindLabel: string
  lineNumber: number
}

const names = new Intl.Collator('pt-BR', { sensitivity: 'accent' })
const kindLabels: Record<ProcedureKind, string> = {
  sub: 'Sub', function: 'Function',
  'property-get': 'Property Get', 'property-let': 'Property Let', 'property-set': 'Property Set',
}
const accessorOrder: Record<ProcedureKind, number> = {
  sub: 0, function: 0, 'property-get': 1, 'property-let': 2, 'property-set': 3,
}

function objectOrder({ kind }: ProcedureObject): number {
  if (kind === 'general') return 0
  if (kind === 'root') return 1
  return 2
}

export function procedureObjects(index: ProcedureIndex): ProcedureObject[] {
  return [...index.objects].sort((a, b) => objectOrder(a) - objectOrder(b) || names.compare(a.label, b.label))
}

function compareProcedures(a: IndexedProcedure, b: IndexedProcedure, nameA: string, nameB: string): number {
  return names.compare(nameA, nameB) || accessorOrder[a.kind] - accessorOrder[b.kind] ||
    a.namePosition.lineNumber - b.namePosition.lineNumber || a.namePosition.column - b.namePosition.column
}

function optionLabels(procedures: readonly IndexedProcedure[]): Map<string, string> {
  const byLabel = new Map<string, IndexedProcedure[]>()
  for (const procedure of procedures) {
    const key = JSON.stringify([procedure.objectId, procedure.label.toLowerCase()])
    const peers = byLabel.get(key) ?? []
    peers.push(procedure)
    byLabel.set(key, peers)
  }

  const labels = new Map<string, string>()
  for (const peers of byLabel.values()) {
    const lineCounts = new Map<number, number>()
    for (const { namePosition: { lineNumber } } of peers) {
      lineCounts.set(lineNumber, (lineCounts.get(lineNumber) ?? 0) + 1)
    }
    for (const { id, label, namePosition: { lineNumber, column } } of peers) {
      const location = lineCounts.get(lineNumber)! > 1 ? `linha ${lineNumber}, coluna ${column}` : `linha ${lineNumber}`
      labels.set(id, peers.length > 1 ? `${label} (${location})` : label)
    }
  }
  return labels
}

export function procedureSelect(index: ProcedureIndex, objectId: string, selectedId: string | null) {
  const general = objectId === GENERAL_OBJECT_ID
  const sortName = (item: IndexedProcedure) => general ? item.name : item.label
  const procedures = index.procedures.filter((procedure) => procedure.objectId === objectId)
    .sort((a, b) => compareProcedures(a, b, sortName(a), sortName(b)))
  const labels = optionLabels(procedures)
  const options = procedures.map(({ id, name }) => ({ id, label: labels.get(id)!, fullName: name }))
  if (general) options.unshift({ id: DECLARATIONS_TARGET_ID, label: '(Declarações)', fullName: '' })

  return {
    options,
    value: options.find(({ id }) => id === selectedId)?.id ?? '',
    disabled: options.length === 0,
    placeholder: options.length ? 'Selecione um procedimento' : 'Sem eventos implementados',
  }
}

export function quickProcedures(index: ProcedureIndex): QuickProcedure[] {
  const objects = new Map(index.objects.map(({ id, label }) => [id, label]))
  const labels = optionLabels(index.procedures)
  return [...index.procedures].sort((a, b) => compareProcedures(a, b, a.name, b.name)).map((procedure) => ({
    id: procedure.id,
    label: labels.get(procedure.id)!,
    searchLabel: procedure.label,
    fullName: procedure.name,
    objectLabel: objects.get(procedure.objectId) ?? '',
    kindLabel: kindLabels[procedure.kind],
    lineNumber: procedure.namePosition.lineNumber,
  }))
}

export function filterQuickProcedures(entries: readonly QuickProcedure[], query: string): readonly QuickProcedure[] {
  if (!query) return entries
  const term = query.toLowerCase()
  return entries.filter(({ searchLabel, fullName, objectLabel, kindLabel }) =>
    [searchLabel, fullName, objectLabel, kindLabel].some((field) => field.toLowerCase().includes(term)))
}
