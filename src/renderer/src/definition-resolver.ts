import type { SearchSource } from '../../shared/search.ts'
import type { Project, SourceFile } from '../../shared/workspace.ts'
import { definitionNamesMatch, scanDefinitions } from './definition-scanner.ts'
import type {
  DefinitionCandidate, DefinitionDeclaration, DefinitionDestination, DefinitionFailure,
  DefinitionRequest, DefinitionResult, DefinitionScope, DefinitionSymbol,
} from './definition-types.ts'
import { sameStamp, stampOf } from './procedure-controller.ts'
import type { ProcedurePosition } from './procedure-types.ts'
import { normalizeSearchText } from './search-engine.ts'
import type { OpenTab } from './tab-session.ts'

interface CatalogSource {
  readonly file: SourceFile
  readonly projects: Set<number>
}

interface IndexedDocument {
  readonly key: string
  readonly kind: SourceFile['kind']
  readonly destination: DefinitionDestination
  readonly declarations: readonly DefinitionDeclaration[]
  readonly sources: CatalogSource[]
}

interface LocatedDeclaration {
  readonly document: IndexedDocument
  readonly declaration: DefinitionDeclaration
}

interface ResolutionContext {
  readonly key: string
  readonly project: number
  readonly position: ProcedurePosition
}

function selectedProjects(scope: DefinitionScope, projects: readonly Project[], origin: number): number[] {
  if (scope.kind === 'all') return projects.map((_, i) => i)
  const index = scope.kind === 'active' ? origin : scope.projectIndex
  return Number.isInteger(index) && index >= 0 && index < projects.length ? [index] : []
}

function catalogSources(projects: readonly Project[], selected: readonly number[]): Iterable<CatalogSource> {
  const sources = new Map<string, CatalogSource>()
  for (const index of selected) {
    for (const file of projects[index].files) {
      const known = sources.get(file.id)
      if (known) known.projects.add(index)
      else sources.set(file.id, { file, projects: new Set([index]) })
    }
  }
  return sources.values()
}

function fileName(file: SourceFile): string {
  return file.path.split(/[\\/]/).at(-1) || file.name
}

function hasUnsupportedReceiver(text: string, { qualifier, range }: DefinitionSymbol): boolean {
  const { lineNumber, column } = range.start
  const before = text.split('\n', lineNumber).at(lineNumber - 1)?.slice(0, column - 1) ?? ''
  if (!qualifier) return /[.!]\s*$/.test(before)
  // C1 informa somente o nome imediatamente anterior ao ponto.
  const receiver = qualifier + '.'
  return before.endsWith(receiver) && /[.!]\s*$/.test(before.slice(0, -receiver.length))
}

function comparePosition(a: ProcedurePosition, b: ProcedurePosition): number {
  return a.lineNumber - b.lineNumber || a.column - b.column
}

function localAt({ declaration, document }: LocatedDeclaration, context: ResolutionContext): boolean {
  const scope = declaration.scope
  return document.key === context.key && !!scope &&
    comparePosition(scope.start, context.position) <= 0 && comparePosition(context.position, scope.end) <= 0
}

function visibleInProject({ document, declaration }: LocatedDeclaration, project: number, context: ResolutionContext): boolean {
  if (declaration.scope || declaration.visibility === 'private' ||
    (declaration.visibility === 'implicit' && (declaration.kind === 'variable' || declaration.kind === 'constant'))) {
    return project === context.project && document.key === context.key
  }
  return declaration.visibility !== 'friend' || project === context.project
}

function isVisible(entry: LocatedDeclaration, context: ResolutionContext): boolean {
  return entry.document.sources.some(({ projects }) =>
    [...projects].some(project => visibleInProject(entry, project, context)))
}

function isType({ declaration: { kind } }: LocatedDeclaration): boolean {
  return kind === 'type' || kind === 'enum' || kind === 'component'
}

function isVariable({ declaration: { kind } }: LocatedDeclaration): boolean {
  return kind === 'variable' || kind === 'parameter'
}

function isGlobal(entry: LocatedDeclaration): boolean {
  return entry.document.kind === 'Módulo' || isType(entry) || entry.declaration.kind === 'enum-member'
}

function nearest(entries: readonly LocatedDeclaration[], context: ResolutionContext): LocatedDeclaration[] {
  const local = entries.filter(entry => localAt(entry, context))
  if (local.length) return local
  const moduleLevel = entries.filter(({ declaration }) => !declaration.scope && declaration.kind !== 'field')
  const own = moduleLevel.filter(({ document }) => document.key === context.key)
  return own.length ? own : moduleLevel.filter(isGlobal)
}

function matching(
  entries: readonly LocatedDeclaration[], name: string, context: ResolutionContext,
): LocatedDeclaration[] {
  return entries.filter(entry => definitionNamesMatch(entry.declaration.name, name) && isVisible(entry, context))
}

function belongsTo({ document, declaration }: LocatedDeclaration, target: LocatedDeclaration): boolean {
  if (document !== target.document) return false
  return target.declaration.kind === 'component'
    ? declaration.container === null && declaration.kind !== 'component'
    : declaration.container?.id === target.declaration.id && declaration.container.kind === target.declaration.kind
}

function declaredTypes(
  variable: LocatedDeclaration, entries: readonly LocatedDeclaration[], projects: readonly Project[],
  context: ResolutionContext,
): LocatedDeclaration[] {
  const declaredType = variable.declaration.declaredType
  if (!declaredType) return []

  const types = new Set<LocatedDeclaration>()
  const projectIndexes = new Set(variable.document.sources.flatMap(source => [...source.projects]))
  for (const project of projectIndexes) {
    if (!visibleInProject(variable, project, context)) continue
    const variableContext = { key: variable.document.key, project, position: variable.declaration.position }
    const available = entries.filter(entry => entry.document.sources.some(source => source.projects.has(project)) &&
      visibleInProject(entry, project, variableContext))
    const names = available.filter(entry => isType(entry) && definitionNamesMatch(entry.declaration.name, declaredType.name))
    const qualifier = declaredType.qualifier
    if (!qualifier) {
      for (const type of nearest(names, variableContext)) types.add(type)
    } else if (definitionNamesMatch(projects[project].name, qualifier)) {
      for (const type of names) types.add(type)
    } else {
      const components = available.filter(entry => entry.declaration.kind === 'component' &&
        definitionNamesMatch(entry.declaration.name, qualifier))
      for (const type of names) {
        if (components.some(component => belongsTo(type, component))) types.add(type)
      }
    }
  }
  return [...types]
}

function resolveName(
  entries: readonly LocatedDeclaration[], request: DefinitionRequest, context: ResolutionContext,
): LocatedDeclaration[] {
  const { name, qualifier } = request.symbol
  const named = matching(entries, name, context)
  if (!qualifier) return nearest(named, context)
  if (definitionNamesMatch(qualifier, 'Me')) {
    return named.filter(({ document, declaration }) => document.key === context.key && declaration.container === null &&
      declaration.kind !== 'component')
  }

  const bindings = nearest(matching(entries, qualifier, context), context)
  if (bindings.some(isVariable)) {
    // Só a declaração do receptor pode definir seu tipo. Object e tipos ambíguos ficam sem destino.
    const types = new Set<LocatedDeclaration>()
    for (const binding of bindings) {
      if (!isVariable(binding)) return []
      const resolved = declaredTypes(binding, entries, request.catalog.projects, context)
      if (resolved.length !== 1) return []
      types.add(resolved[0])
    }
    if (types.size !== 1) return []
    const [type] = types
    return named.filter(entry => belongsTo(entry, type))
  }
  const containers = bindings.filter(isType)
  return named.filter(entry => containers.some(container => belongsTo(entry, container)))
}

function candidate(entry: LocatedDeclaration, requestId: number, context: ResolutionContext): DefinitionCandidate {
  const { document, declaration } = entry
  const sourceIds: string[] = []
  const projectIndexes = new Set<number>()
  let file: SourceFile | undefined
  for (const source of document.sources) {
    const visible = [...source.projects].filter(project => visibleInProject(entry, project, context))
    if (!visible.length) continue
    file ??= source.file
    sourceIds.push(source.file.id)
    for (const project of visible) projectIndexes.add(project)
  }

  return {
    id: JSON.stringify([requestId, document.key, declaration.id]),
    requestId,
    declarationId: declaration.id,
    documentKey: document.key,
    sourceIds,
    projectIndexes: [...projectIndexes].sort((a, b) => a - b),
    fileName: fileName(file!),
    name: declaration.name,
    kind: declaration.kind,
    position: declaration.position,
    destination: document.destination,
  }
}

export async function resolveDefinitions(
  request: DefinitionRequest,
  { tabs, inspect, isCurrent, scan = scanDefinitions }: {
    tabs: () => readonly OpenTab[]
    inspect: (id: string) => Promise<SearchSource>
    isCurrent: () => boolean
    scan?: typeof scanDefinitions
  },
): Promise<DefinitionResult> {
  const { id: requestId, stamp, catalog } = request
  const cancelled: DefinitionResult = { requestId, status: 'cancelled', candidates: [], failures: [] }
  const byKey = (key: string) => tabs().find(tab => tab.key === key)
  const currentOrigin = () => {
    const tab = byKey(stamp.key)
    return tab && sameStamp(stamp, stampOf(tab)) ? tab : undefined
  }

  const origin = currentOrigin()
  if (!origin || !isCurrent()) return cancelled

  const originProject = catalog.projects.findIndex(project => project.files.some(file => file.id === origin.file.id))
  const selected = selectedProjects(request.scope, catalog.projects, originProject)
  if (originProject === -1 || !selected.length) return cancelled
  if (hasUnsupportedReceiver(origin.document.text, request.symbol)) {
    return { requestId, status: 'complete', candidates: [], failures: [] }
  }

  const documents = new Map<string, IndexedDocument>()
  const failures: DefinitionFailure[] = []
  for (const source of catalogSources(catalog.projects, selected)) {
    // Ceder ao loop permite processar edições e novos comandos mesmo com todas as abas abertas.
    if (documents.size || failures.length) await new Promise<void>(done => setTimeout(done, 0))
    if (!isCurrent() || !currentOrigin()) return cancelled

    const { file } = source
    let tab = tabs().find(tab => tab.file.id === file.id || tab.ids.includes(file.id))
    let key: string
    let diskText = ''
    if (tab) {
      key = tab.key
    } else {
      try {
        const read = await inspect(file.id)
        key = read.documentKey
        diskText = read.text
      } catch {
        if (!isCurrent() || !currentOrigin()) return cancelled
        failures.push({ sourceId: file.id, fileName: fileName(file), message: 'Não foi possível ler este fonte.' })
        continue
      }
      if (!isCurrent() || !currentOrigin()) return cancelled
      tab = byKey(key)
    }

    const known = documents.get(key)
    if (known) {
      known.sources.push(source)
      continue
    }

    const kind = tab?.file.kind ?? file.kind
    const text = tab?.document.text ?? normalizeSearchText(diskText)
    const destination: DefinitionDestination = tab ? { kind: 'open', stamp: stampOf(tab) } : { kind: 'closed', text }
    const declarations = scan({ kind, text,
      stamp: destination.kind === 'open' ? destination.stamp : { key, generation: 0, editVersion: 0 } })
    documents.set(key, { key, kind, destination, declarations, sources: [source] })
  }

  if (!isCurrent() || !currentOrigin()) return cancelled
  // Uma aba pode mudar depois de analisada, inclusive quando sua declaração ocultava outro resultado.
  const openByKey = new Map(tabs().map(tab => [tab.key, tab]))
  for (const { key, destination } of documents.values()) {
    const tab = openByKey.get(key)
    if (destination.kind === 'open' ? !tab || !sameStamp(destination.stamp, stampOf(tab)) : !!tab) return cancelled
  }

  const context = { key: stamp.key, project: originProject, position: request.symbol.range.start }
  const entries = [...documents.values()].flatMap(document =>
    document.declarations.map(declaration => ({ document, declaration })))
  const candidates = resolveName(entries, request, context).map(entry => candidate(entry, requestId, context))
  return { requestId, status: failures.length ? 'partial' : 'complete', candidates, failures }
}
