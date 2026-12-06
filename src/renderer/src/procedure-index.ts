import {
  DECLARATIONS_TARGET_ID, GENERAL_OBJECT_ID,
  type BuildProcedureIndex, type ContextAt, type IndexedProcedure, type ProcedureIndex, type ProcedureInput, type ProcedureObject,
  type ProcedurePosition, type ProcedureRange, type ProcedureScan, type ScannedProcedure,
} from './procedure-types.ts'

type CatalogObject = ProcedureObject & { readonly instanceName?: string }

const cursorBounds = Symbol('cursorBounds')

interface CursorBounds {
  readonly lineLengths: readonly number[]
  readonly procedureEndColumns: readonly number[]
}

interface CatalogIndex extends ProcedureIndex {
  readonly objects: readonly CatalogObject[]
  readonly [cursorBounds]?: CursorBounds
}

const generalObject: ProcedureObject = { id: GENERAL_OBJECT_ID, label: '(Geral)', kind: 'general', prefix: null }
const declarationsContext = { objectId: GENERAL_OBJECT_ID, procedureId: DECLARATIONS_TARGET_ID }
const accessorSuffix = { 'property-get': 'Get', 'property-let': 'Let', 'property-set': 'Set' } as const

const identifier = String.raw`[\p{L}_][\p{L}\p{M}\p{N}_]*`
const designerBegin = new RegExp(String.raw`^Begin[ \t]+(${identifier}(?:\.${identifier})*)(?:[ \t]+(${identifier}))?$`, 'iu')
const withEvents = new RegExp(String.raw`^(?:(?:Public|Private|Friend|Global|Dim)[ \t]+)*WithEvents[ \t]+(${identifier})[ \t]+As(?=[ \t]|$)`, 'iu')

function comparePosition(left: ProcedurePosition, right: ProcedurePosition): number {
  return left.lineNumber - right.lineNumber || left.column - right.column
}

function designerStatement(line: string): string {
  return line.split("'", 1)[0].trim()
}

function designerChildren(lines: readonly string[], designer: ProcedureRange): ProcedureObject[] {
  const objects: ProcedureObject[] = []
  const seen = new Set<string>()
  const blocks: ('object' | 'property')[] = ['object']
  let propertyDepth = 0

  for (let lineNumber = designer.start.lineNumber + 1; lineNumber <= designer.end.lineNumber; lineNumber++) {
    const line = designerStatement(lines[lineNumber - 1])
    if (/^BeginProperty(?:[ \t]|$)/i.test(line)) {
      blocks.push('property')
      propertyDepth++
    } else if (/^Begin(?:[ \t]|$)/i.test(line)) {
      blocks.push('object')
      if (propertyDepth) continue

      const match = designerBegin.exec(line)
      if (!match?.[2]) continue
      const [, type, name] = match
      const key = `${type.toLowerCase()}:${name.toLowerCase()}`
      if (seen.has(key)) continue

      seen.add(key)
      const kind = /^(?:VB\.)?Menu$/i.test(type) ? 'menu' : 'control'
      objects.push({ id: `${kind}:${lineNumber}`, label: name, kind, prefix: name })
    } else if (line.toLowerCase() === 'endproperty' && blocks.at(-1) === 'property') {
      blocks.pop()
      propertyDepth--
    } else if (line.toLowerCase() === 'end' && blocks.at(-1) === 'object') {
      blocks.pop()
      if (!blocks.length) break
    }
  }
  return objects
}

function withEventsObjects(scan: ProcedureScan): ProcedureObject[] {
  const objects: ProcedureObject[] = []
  let routineIndex = 0
  for (const line of scan.codeLines) {
    const name = withEvents.exec(line.text)?.[1]
    if (!name) continue

    const { start } = line.range
    while (routineIndex < scan.procedures.length &&
        comparePosition(scan.procedures[routineIndex].range.end, start) < 0) {
      routineIndex++
    }
    const routine = scan.procedures[routineIndex]
    if (routine && comparePosition(routine.range.start, start) <= 0) continue

    objects.push({
      id: `with-events:${start.lineNumber}:${start.column}`, label: name, kind: 'with-events', prefix: name,
    })
  }
  return objects
}

function rootObject(
  kind: ProcedureInput['kind'], type?: string, instanceName?: string,
): CatalogObject | undefined {
  let prefix: string | undefined
  switch (kind) {
    case 'Classe':
      prefix = 'Class'
      break
    case 'Controle':
      prefix = 'UserControl'
      break
    case 'Formulário':
      if (/^(?:VB\.)?MDIForm$/i.test(type ?? '')) prefix = 'MDIForm'
      if (/^(?:VB\.)?Form$/i.test(type ?? '')) prefix = 'Form'
      break
    case 'Designer':
      prefix = instanceName
      break
  }
  if (!prefix) return

  const root: ProcedureObject = { id: 'root', label: prefix, kind: 'root', prefix }
  return instanceName ? { ...root, instanceName } : root
}

function indexProcedure(
  routine: ScannedProcedure, byPrefix: ReadonlyMap<string, ProcedureObject | null>,
): IndexedProcedure {
  const { name, kind } = routine
  if (kind === 'sub') {
    // Procura da direita para a esquerda para priorizar o prefixo completo mais longo.
    for (let split = name.lastIndexOf('_', name.length - 2); split > 0; split = name.lastIndexOf('_', split - 1)) {
      const object = byPrefix.get(name.slice(0, split).toLowerCase())
      if (object === null) break
      if (object) return { ...routine, objectId: object.id, label: name.slice(split + 1) }
    }
  }
  const label = kind === 'sub' || kind === 'function' ? name : `${name} (${accessorSuffix[kind]})`
  return { ...routine, objectId: GENERAL_OBJECT_ID, label }
}

export const buildProcedureIndex = ((input, scan): CatalogIndex => {
  const lines = input.text.split('\n')
  const objects: CatalogObject[] = [generalObject]
  if (input.kind !== 'Módulo') {
    const { designer } = scan
    const header = designer && designerBegin.exec(designerStatement(lines[designer.start.lineNumber - 1]))
    const root = rootObject(input.kind, header?.[1], header?.[2])
    if (root) objects.push(root)

    if (input.kind !== 'Designer' || root) {
      if (designer) objects.push(...designerChildren(lines, designer))
      objects.push(...withEventsObjects(scan))
    }
  }

  // Uma colisão mantém ambos os objetos selecionáveis e deixa a Sub em (Geral).
  const byPrefix = new Map<string, ProcedureObject | null>()
  for (const object of objects) {
    if (object.prefix === null) continue
    const key = object.prefix.toLowerCase()
    byPrefix.set(key, byPrefix.has(key) ? null : object)
  }
  const index: CatalogIndex = {
    stamp: scan.stamp,
    declarations: scan.declarations,
    objects,
    procedures: scan.procedures.map((routine) => indexProcedure(routine, byPrefix)),
  }
  const bounds: CursorBounds = {
    lineLengths: lines.map((line) => line.length),
    procedureEndColumns: index.procedures.map(({ range: { end } }) => {
      const line = lines[end.lineNumber - 1]
      // O C1 termina no último caractere do código. O Monaco também permite o cursor após ele.
      return /^[ \t]*(?:'.*)?$/.test(line.slice(end.column)) ? line.length + 1 : end.column
    }),
  }
  // Os limites acompanham o índice também por meio de um proxy reativo.
  Object.defineProperty(index, cursorBounds, { value: bounds, configurable: true })
  return index
}) satisfies BuildProcedureIndex

export const contextAt: ContextAt = (index, position) => {
  const { lineNumber, column } = position
  if (!Number.isInteger(lineNumber) || !Number.isInteger(column) || lineNumber < 1 || column < 1) {
    return declarationsContext
  }
  const bounds = (index as CatalogIndex)[cursorBounds]
  if (bounds && (lineNumber > bounds.lineLengths.length || column > bounds.lineLengths[lineNumber - 1] + 1)) {
    return declarationsContext
  }

  let left = 0
  let right = index.procedures.length
  while (left < right) {
    const middle = left + Math.floor((right - left) / 2)
    if (comparePosition(index.procedures[middle].range.start, position) <= 0) {
      left = middle + 1
    } else {
      right = middle
    }
  }

  const candidate = index.procedures[left - 1]
  if (!candidate) return declarationsContext

  const end = candidate.range.end
  const endColumn = bounds?.procedureEndColumns[left - 1] ?? end.column
  if (lineNumber > end.lineNumber || (lineNumber === end.lineNumber && column > endColumn)) {
    return declarationsContext
  }
  return { objectId: candidate.objectId, procedureId: candidate.id }
}
