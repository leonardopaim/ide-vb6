import type { SourceKind } from '../../shared/workspace.ts'
import { dateLiteralEnd, positionInLogicalLine, procedureSource, scanProcedures } from './procedure-scanner.ts'
import type { LogicalCodeLine, ProcedureInput, ProcedurePosition, ScannedProcedure } from './procedure-types.ts'
import type { DefinitionContainer, DefinitionDeclaration, DefinitionName, DefinitionSymbol } from './definition-types.ts'

const identifier = /[\p{L}_][\p{L}\p{M}\p{N}_]*[$%&!#@]?/uy
const numericLiteral = /(?:&[Hh][0-9a-fA-F]+&?|&[Oo]?[0-7]+&?|(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][+-]?\d+)?[%&!#@]?)/y
const stringLiteral = /"(?:[^"]|"")*(?:"|$)/y
const typeSuffix = /[$%&!#@]$/
const declarationStart = /^(?:Public|Private|Friend|Global|Static|Dim|WithEvents|Const|Type|Enum|Declare|End[ \t]+(?:Type|Enum))(?=[ \t]|$)/i
const metadataStatement = /^(?:#|Attribute(?:[ \t]|$))/i
const externalDeclaration = /^(?:(?:Public|Private)[ \t]+)?Declare(?:[ \t]|$)/i
const componentAttribute = /^Attribute[ \t]+VB_Name[ \t]*=[ \t]*"([\p{L}_][\p{L}\p{M}\p{N}_]*)"$/diu
const typeEnd = /^End[ \t]+(Type|Enum)$/i
const modifiers = new Set(['public', 'private', 'friend', 'global', 'static', 'dim', 'withevents'])
const parameterModifiers = new Set(['byval', 'byref', 'optional', 'paramarray'])
const reserved = new Set(`
  access addressof alias and any appactivate as attribute base begin beginproperty binary boolean byref byte byval
  call case class close compare const currency database date decimal declare defbool defbyte defcur defdate defdbl
  defdec defint deflng defobj defsng defstr defvar dim do double each else elseif empty end endproperty enum eqv
  erase error event exit explicit false for friend function get global gosub goto if imp implements input integer
  is let lib like line lock long loop lset me mid mod name new next not nothing null object on open option optional
  or output paramarray preserve print private property public put raiseevent random read redim rem reset resume
  return rset seek select set single static step stop string sub then to true type typeof unlock until variant
  version wend while width with withevents write xor
`.trim().split(/\s+/))

interface Token {
  readonly kind: 'name' | 'punctuation' | 'literal'
  readonly text: string
  readonly start: number
  readonly end: number
}

function word(token: Token | undefined): string | undefined {
  return token?.kind === 'name' ? token.text.toLowerCase() : undefined
}

function isName(token: Token | undefined): token is Token {
  return token?.kind === 'name' && !reserved.has(token.text.replace(typeSuffix, '').toLowerCase())
}

function* tokenize(text: string): IterableIterator<Token> {
  for (let start = 0; start < text.length;) {
    const char = text[start]
    if (/\s/u.test(char)) {
      start++
      continue
    }

    identifier.lastIndex = numericLiteral.lastIndex = stringLiteral.lastIndex = start
    let kind: Token['kind'] = 'punctuation'
    let end = start + 1
    if (identifier.test(text)) {
      kind = 'name'
      end = identifier.lastIndex
    } else if (numericLiteral.test(text)) {
      kind = 'literal'
      end = numericLiteral.lastIndex
    } else if (char === '"' && stringLiteral.test(text)) {
      kind = 'literal'
      end = stringLiteral.lastIndex
    } else if (char === '#') {
      const dateEnd = dateLiteralEnd(text, start)
      if (dateEnd !== undefined) {
        kind = 'literal'
        end = dateEnd
      }
    }
    yield { kind, text: text.slice(start, end), start, end }
    start = end
  }
}

function comparePosition(left: ProcedurePosition, right: ProcedurePosition): number {
  return left.lineNumber - right.lineNumber || left.column - right.column
}

export function definitionNamesMatch(left: string, right: string): boolean {
  const leftSuffix = typeSuffix.exec(left)?.[0]
  const rightSuffix = typeSuffix.exec(right)?.[0]
  return (!leftSuffix || !rightSuffix || leftSuffix === rightSuffix) &&
    left.replace(typeSuffix, '').toLowerCase() === right.replace(typeSuffix, '').toLowerCase()
}

export function symbolAt(text: string, position: ProcedurePosition, kind: SourceKind): DefinitionSymbol | null {
  const { lineNumber, column } = position
  if (!Number.isInteger(lineNumber) || !Number.isInteger(column) || lineNumber < 1 || column < 1) return null

  const { lines, statements } = procedureSource({ text, kind }, (line) => declarationStart.test(line))
  if (lineNumber > lines.length || column > lines[lineNumber - 1].length + 1) return null

  for (const line of statements) {
    if (line.range.start.lineNumber > lineNumber) break
    if (line.range.end.lineNumber < lineNumber || metadataStatement.test(line.text) || externalDeclaration.test(line.text)) continue
    const segment = line.segments.find(({ position, length }) => position.lineNumber === lineNumber &&
      position.column <= column && column <= position.column + length)
    if (!segment) continue

    const index = segment.offset + column - segment.position.column
    const tokens = Array.from(tokenize(line.text))
    const match = tokens.findIndex((token) => isName(token) && token.start <= index && index < token.end)
    const selected = match === -1 ? tokens.findIndex((token) => isName(token) && token.end === index) : match
    if (selected === -1) continue
    const token = tokens[selected]
    const dot = tokens[selected - 1]
    const prefix = tokens[selected - 2]
    const qualifier = dot?.text === '.' && dot.end === token.start && prefix?.end === dot.start &&
      (word(prefix) === 'me' || isName(prefix)) ? prefix.text : undefined
    const start = positionInLogicalLine(line, token.start)
    const range = { start, end: { lineNumber: start.lineNumber, column: start.column + token.text.length } }
    return qualifier ? { name: token.text, qualifier, range } : { name: token.text, range }
  }
  return null
}

function declaration(
  name: string, kind: DefinitionDeclaration['kind'], position: ProcedurePosition,
  visibility: DefinitionDeclaration['visibility'], container: DefinitionContainer | null = null,
): DefinitionDeclaration {
  const id = [kind, position.lineNumber, position.column].join(':')
  return { id, name, kind, position, visibility, container }
}

function* splitItems(tokens: readonly Token[], start: number, inSignature = false): IterableIterator<Token[]> {
  let first = start
  let depth = 0
  for (let index = start; index < tokens.length; index++) {
    const { text } = tokens[index]
    if (text === '(') {
      depth++
    } else if (text === ')') {
      if (depth === 0 && inSignature) {
        yield tokens.slice(first, index)
        return
      }
      depth = Math.max(0, depth - 1)
    } else if (text === ',' && depth === 0) {
      yield tokens.slice(first, index)
      first = index + 1
    }
  }
  yield tokens.slice(first)
}

function afterDimensions(tokens: readonly Token[], start: number): number {
  if (tokens[start]?.text !== '(') return start
  let depth = 1
  for (let index = start + 1; index < tokens.length; index++) {
    const { text } = tokens[index]
    if (text === '(') depth++
    if (text === ')') {
      depth--
      if (depth === 0) return index + 1
    }
  }
  return tokens.length
}

function readDeclaredType(tokens: readonly Token[], start: number): DefinitionName | undefined {
  if (word(tokens[start]) !== 'as') return
  const index = word(tokens[start + 1]) === 'new' ? start + 2 : start + 1
  const first = tokens[index]
  if (first?.kind !== 'name') return
  const member = tokens[index + 2]
  if (tokens[index + 1]?.text === '.' && member?.kind === 'name') {
    return { qualifier: first.text, name: member.text }
  }
  return { name: first.text }
}

function routineContainer(routine: ScannedProcedure): DefinitionContainer {
  return { id: routine.id, name: routine.name, kind: 'procedure' }
}

function* parameters(line: LogicalCodeLine, routine: ScannedProcedure): IterableIterator<DefinitionDeclaration> {
  const tokens = Array.from(tokenize(line.text))
  const segment = line.segments.find(({ position, length }) => position.lineNumber === routine.namePosition.lineNumber &&
    position.column <= routine.namePosition.column && routine.namePosition.column < position.column + length)!
  const offset = segment.offset + routine.namePosition.column - segment.position.column
  const opening = tokens.findIndex(({ start }) => start === offset) + 1
  if (tokens[opening]?.text !== '(') return

  const container = routineContainer(routine)
  for (const item of splitItems(tokens, opening + 1, true)) {
    const nameIndex = item.findIndex((token) => !parameterModifiers.has(word(token) ?? ''))
    const name = item[nameIndex]
    if (!isName(name)) continue
    const entry = declaration(name.text, 'parameter', positionInLogicalLine(line, name.start), 'implicit', container)
    const declaredType = readDeclaredType(item, afterDimensions(item, nameIndex + 1))
    yield { ...entry, scope: routine.range, ...(declaredType && { declaredType }) }
  }
}

/** Para fontes fechados, o chamador fornece a chave física e gerações/versões zero reservadas. */
export function scanDefinitions(input: ProcedureInput): DefinitionDeclaration[] {
  const declarations: DefinitionDeclaration[] = []
  const scan = scanProcedures(input, {
    startsDeclaration: (line) => declarationStart.test(line),
    onHeaderAttribute(line) {
      const match = componentAttribute.exec(line.text)
      if (!declarations.length && match) {
        declarations.push(declaration(match[1], 'component', positionInLogicalLine(line, match.indices![1][0]), 'implicit'))
      }
    },
  })

  let routineIndex = 0
  let aggregate: { container: DefinitionContainer; visibility: DefinitionDeclaration['visibility'] } | undefined
  for (const line of scan.codeLines) {
    if (metadataStatement.test(line.text)) continue
    if (externalDeclaration.test(line.text)) {
      aggregate = undefined
      continue
    }
    while (scan.procedures[routineIndex] && comparePosition(scan.procedures[routineIndex].range.end, line.range.start) < 0) {
      routineIndex++
    }

    const nextRoutine = scan.procedures[routineIndex]
    const relation = nextRoutine ? comparePosition(line.range.start, nextRoutine.range.start) : -1
    const routine = relation >= 0 ? nextRoutine : undefined
    if (routine && relation === 0) {
      aggregate = undefined
      declarations.push(declaration(routine.name, routine.kind, routine.namePosition, routine.visibility))
      declarations.push(...parameters(line, routine))
      continue
    }

    const end = typeEnd.exec(line.text)?.[1].toLowerCase()
    if (end) {
      if (aggregate?.container.kind === end) aggregate = undefined
      continue
    }
    const startsDeclaration = declarationStart.test(line.text)
    if (!startsDeclaration && !aggregate) continue

    const tokens = Array.from(tokenize(line.text))
    if (!startsDeclaration && aggregate) {
      const [name] = tokens
      if (!isName(name)) continue
      const { container, visibility } = aggregate
      if (container.kind === 'enum' && (!tokens[1] || tokens[1].text === '=')) {
        declarations.push(declaration(name.text, 'enum-member', positionInLogicalLine(line, name.start), visibility, container))
      } else if (container.kind === 'type') {
        const declaredType = readDeclaredType(tokens, afterDimensions(tokens, 1))
        if (declaredType) {
          const field = declaration(name.text, 'field', positionInLogicalLine(line, name.start), visibility, container)
          declarations.push({ ...field, declaredType })
        }
      }
      continue
    }

    aggregate = undefined
    const firstItem = tokens.findIndex((token) => !modifiers.has(word(token) ?? ''))
    if (firstItem === -1) continue
    const prefix = tokens.slice(0, firstItem).map(word)
    const explicit = prefix.find((value) => value === 'private' || value === 'public' || value === 'friend' || value === 'global')
    const visibility = explicit === 'global' ? 'public' : (explicit ?? 'implicit')
    const keyword = word(tokens[firstItem])
    if (keyword === 'type' || keyword === 'enum') {
      const name = tokens[firstItem + 1]
      if (isName(name)) {
        const entry = declaration(name.text, keyword, positionInLogicalLine(line, name.start), visibility)
        declarations.push(entry)
        aggregate = { container: { id: entry.id, name: entry.name, kind: keyword }, visibility }
      }
      continue
    }

    const constant = keyword === 'const'
    if (!constant && !prefix.length) continue
    const local = routine && !explicit ? routine : undefined
    const container = local ? routineContainer(local) : null
    for (const item of splitItems(tokens, firstItem + (constant ? 1 : 0))) {
      const [name, next] = item
      if (!isName(name) || (next && word(next) !== 'as' && next.text !== '(' && !(constant && next.text === '='))) continue
      const kind = constant ? 'constant' : 'variable'
      const entry = declaration(name.text, kind, positionInLogicalLine(line, name.start), visibility, container)
      const declaredType = readDeclaredType(item, afterDimensions(item, 1))
      declarations.push({ ...entry, ...(local && { scope: local.range }), ...(declaredType && { declaredType }) })
    }
  }
  return declarations
}
