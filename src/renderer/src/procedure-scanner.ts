import type {
  LogicalCodeLine, LogicalCodeSegment, ProcedureInput, ProcedureKind, ProcedurePosition,
  ProcedureRange, ProcedureScan, ProcedureVisibility, ScannedProcedure,
} from './procedure-types.ts'

const remComment = /^\s*(?:[0-9]+[ \t]+)?Rem(?=[ \t:]|$)/i
const inlineRemPrefix = /^\s*(?:[0-9]+[ \t]+)?(?:(?:If|ElseIf)\b.*\b(?:Then|Else)|Else)[ \t]+$/i
const attribute = /^Attribute(?:[ \t]+|$)/i
const nameAttribute = /^Attribute[ \t]+VB_Name(?=[ \t]*(?:=|$))/i
const version = /^VERSION[ \t]+\d+(?:\.\d+)?(?:[ \t]+CLASS)?(?:[ \t]|$)/i
const designerObject = /^Object[ \t]*=/i
const beginBlock = /^Begin(?:[ \t]+.+)?$/i
const beginProperty = /^BeginProperty(?:[ \t]+.+)?$/i
const endBlock = /^End$/i
const endProperty = /^EndProperty$/i
const conditionalDirective = /^#(?:If|ElseIf|Else|End[ \t]+If)\b/i
const routineHeader = /^((?:(?:Public|Private|Friend|Static)[ \t]+)*)(Sub|Function|Property[ \t]+(?:Get|Let|Set))[ \t]+([\p{L}_][\p{L}\p{M}\p{N}_]*[$%&!#@]?)/diu
const routineEnd = /^End[ \t]+(Sub|Function|Property)$/i
const pendingModifiers = /^(?:(?:Public|Private|Friend|Static)[ \t]+)*(?:Public|Private|Friend|Static|Declare)$/i
const pendingDeclarationModifiers = /^(?:(?:Public|Private|Friend|Global|Static|Dim|WithEvents)[ \t]+)*(?:Public|Private|Friend|Global|Static|Dim|WithEvents)$/i
const dateLiteral = /#(?=[^#\r\n]*[0-9])(?:[0-9/., \t:-]|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|AM|PM)\b)+#(?![\p{L}\p{M}\p{N}_])/iuy

export function dateLiteralEnd(text: string, offset: number): number | undefined {
  // Um # junto a um identificador ou um número pode ser um sufixo de tipo.
  if (/[\p{L}\p{M}\p{N}_]$/u.test(text.slice(Math.max(0, offset - 2), offset))) return
  dateLiteral.lastIndex = offset
  if (dateLiteral.test(text)) return dateLiteral.lastIndex
}

interface PhysicalStatement {
  text: string
  column: number
  continues: boolean
}

function* physicalStatements(line: string): IterableIterator<PhysicalStatement> {
  let start = 0
  let quoted = false
  let end = line.length
  for (let offset = 0; offset < line.length; offset++) {
    if (offset === start && remComment.test(line.slice(start))) {
      end = offset
      break
    }
    const char = line[offset]
    if (char === '"') {
      if (quoted && line[offset + 1] === '"') {
        offset++
      } else {
        quoted = !quoted
      }
    } else if (!quoted && char === "'") {
      end = offset
      break
    } else if (!quoted && char === '#') {
      const dateEnd = dateLiteralEnd(line, offset)
      if (dateEnd !== undefined) offset = dateEnd - 1
    } else if (!quoted && (char === 'r' || char === 'R') &&
        remComment.test(line.slice(offset)) && inlineRemPrefix.test(line.slice(start, offset))) {
      end = offset
      break
    } else if (!quoted && char === ':' && line[offset + 1] !== '=') {
      yield { text: line.slice(start, offset), column: start + 1, continues: false }
      start = offset + 1
    }
  }

  const tail = line.slice(start, end)
  const continuation = quoted ? null : /[ \t]+_[ \t]*$/.exec(tail)
  yield {
    text: continuation ? tail.slice(0, continuation.index) : tail,
    column: start + 1,
    continues: continuation !== null,
  }
}

function endOfLine(lines: readonly string[], lineNumber: number): ProcedurePosition {
  return { lineNumber, column: lines[lineNumber - 1].length + 1 }
}

function headerLine(line: string): { text: string; column: number } {
  // Os registros persistidos do designer começam no primeiro campo da linha.
  const first = physicalStatements(line).next().value
  const text = first?.text.trim() ?? ''
  return { text, column: text ? line.length - line.trimStart().length + 1 : 1 }
}

function persistedHeader(
  lines: readonly string[], kind: ProcedureInput['kind'],
): { codeStart: number; designer: ProcedureRange | null } {
  if (kind === 'Módulo') return { codeStart: 0, designer: null }

  const isClass = kind === 'Classe'
  let offset = 0
  let hasVersion = false
  while (offset < lines.length) {
    const { text } = headerLine(lines[offset])
    if (version.test(text)) {
      hasVersion = true
    } else if (text && (isClass || !designerObject.test(text))) {
      break
    }
    offset++
  }

  const first = offset < lines.length ? headerLine(lines[offset]) : null
  const opensBlock = first && (isClass ? /^Begin$/i.test(first.text) : beginBlock.test(first.text))
  if (!opensBlock) {
    if (!hasVersion) return { codeStart: 0, designer: null }

    const recovery = lines.findIndex((line, index) => index >= offset && nameAttribute.test(line.trimStart()))
    return { codeStart: recovery === -1 ? offset : recovery, designer: null }
  }

  const start = { lineNumber: offset + 1, column: first.column }
  const blocks: ('block' | 'property')[] = ['block']
  for (offset++; offset < lines.length; offset++) {
    const { text, column } = headerLine(lines[offset])
    if (nameAttribute.test(text)) {
      // Um Attribute VB_Name encerra também um cabeçalho que perdeu o End.
      const end = endOfLine(lines, offset)
      return { codeStart: offset, designer: isClass ? null : { start, end } }
    }
    if (beginBlock.test(text)) {
      blocks.push('block')
    } else if (beginProperty.test(text)) {
      blocks.push('property')
    } else if ((blocks.at(-1) === 'property' && endProperty.test(text)) ||
        (blocks.at(-1) === 'block' && endBlock.test(text))) {
      blocks.pop()
      if (!blocks.length) {
        const end = { lineNumber: offset + 1, column: column + text.length - 1 }
        return { codeStart: offset + 1, designer: isClass ? null : { start, end } }
      }
    }
  }

  const end = endOfLine(lines, lines.length)
  return { codeStart: offset, designer: isClass ? null : { start, end } }
}

function logicalCodeLine(text: string, segments: LogicalCodeSegment[]): LogicalCodeLine {
  const start = segments[0].position
  const last = segments[segments.length - 1]
  const end = { lineNumber: last.position.lineNumber, column: last.position.column + last.length - 1 }
  return { text, segments, range: { start, end } }
}

function* logicalCodeLines(
  lines: readonly string[], codeStart: number, startsDeclaration?: (text: string) => boolean,
): IterableIterator<LogicalCodeLine> {
  let text = ''
  let segments: LogicalCodeSegment[] = []
  for (let offset = codeStart; offset < lines.length; offset++) {
    for (const part of physicalStatements(lines[offset])) {
      const content = part.text.trim()
      // Durante uma edição, um sublinhado pendente pode preceder uma instrução independente.
      if (segments.length && (routineEnd.test(content) || conditionalDirective.test(content) ||
          attribute.test(content) || (routineHeader.test(content) && !pendingModifiers.test(text)) ||
          (startsDeclaration?.(content) && !pendingDeclarationModifiers.test(text)))) {
        yield logicalCodeLine(text, segments)
        text = ''
        segments = []
      }
      if (content) {
        const column = part.column + part.text.length - part.text.trimStart().length
        if (text) text += ' '
        segments.push({ offset: text.length, length: content.length, position: { lineNumber: offset + 1, column } })
        text += content
      }
      if (!part.continues && segments.length) {
        yield logicalCodeLine(text, segments)
        text = ''
        segments = []
      }
    }
  }
  if (segments.length) yield logicalCodeLine(text, segments)
}

export function procedureSource(
  input: Pick<ProcedureInput, 'text' | 'kind'>, startsDeclaration?: (text: string) => boolean,
) {
  const lines = input.text.split('\n')
  const { codeStart, designer } = persistedHeader(lines, input.kind)
  return { lines, designer, statements: logicalCodeLines(lines, codeStart, startsDeclaration) }
}

type ProcedureHeader = Omit<ScannedProcedure, 'range'>

export function positionInLogicalLine(line: LogicalCodeLine, index: number): ProcedurePosition {
  const segment = line.segments.find(({ offset, length }) => offset <= index && index < offset + length)!
  return { lineNumber: segment.position.lineNumber, column: segment.position.column + index - segment.offset }
}

function readProcedureHeader(line: LogicalCodeLine): ProcedureHeader | undefined {
  const match = routineHeader.exec(line.text)
  if (!match) return

  const modifiers = match[1].toLowerCase().trim().split(/[ \t]+/)
  const visibility: ProcedureVisibility = modifiers.find(
    (modifier) => modifier === 'public' || modifier === 'private' || modifier === 'friend',
  ) ?? 'implicit'
  const kind = match[2].toLowerCase().replace(/[ \t]+/g, '-') as ProcedureKind
  const name = match[3]
  const [nameOffset] = match.indices![3]
  const namePosition = positionInLogicalLine(line, nameOffset)
  return {
    id: [kind, namePosition.lineNumber, namePosition.column].join(':'),
    name,
    kind,
    visibility,
    isStatic: modifiers.includes('static'),
    namePosition,
  }
}

function previousPosition(lines: readonly string[], position: ProcedurePosition): ProcedurePosition {
  if (position.column > 1) return { lineNumber: position.lineNumber, column: position.column - 1 }
  return endOfLine(lines, position.lineNumber - 1)
}

interface ScanProcedureOptions {
  startsDeclaration?(text: string): boolean
  onHeaderAttribute?(line: LogicalCodeLine): void
}

export function scanProcedures(input: ProcedureInput, options?: ScanProcedureOptions): ProcedureScan {
  const { lines, designer, statements } = procedureSource(input, options?.startsDeclaration)
  const codeLines: LogicalCodeLine[] = []
  const procedures: ScannedProcedure[] = []
  let declarations: ProcedurePosition | undefined
  let active: { header: ProcedureHeader; start: ProcedurePosition } | undefined

  function closeProcedure(end: ProcedurePosition): void {
    if (!active) return
    procedures.push({ ...active.header, range: { start: active.start, end } })
    active = undefined
  }

  for (const line of statements) {
    if (attribute.test(line.text)) {
      if (!codeLines.length) options?.onHeaderAttribute?.(line)
      continue
    }
    codeLines.push(line)
    if (!conditionalDirective.test(line.text)) declarations ??= line.range.start

    const header = readProcedureHeader(line)
    if (header) {
      if (active) closeProcedure(previousPosition(lines, line.range.start))
      active = { header, start: line.range.start }
    } else if (active) {
      const closingKind = routineEnd.exec(line.text)?.[1].toLowerCase()
      if (closingKind && (active.header.kind === closingKind ||
          (closingKind === 'property' && active.header.kind.startsWith('property-')))) {
        closeProcedure(line.range.end)
      }
    }
  }
  if (active) closeProcedure(endOfLine(lines, lines.length))

  return {
    stamp: input.stamp,
    declarations: declarations ?? { lineNumber: 1, column: 1 },
    codeLines,
    designer,
    procedures,
  }
}
