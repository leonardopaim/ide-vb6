import type { Interpretation, SourceEol, VbText } from '../shared/workspace.ts'

type Encoding = VbText['encoding']

export type SourceSeparator = '\r\n' | '\n' | '\r'

export interface SourceFormat {
  readonly encoding: Encoding
  readonly bom: Buffer
}

export interface SourceLines {
  readonly eol: SourceEol
  readonly separators: readonly SourceSeparator[]
  readonly preferredSeparator: SourceSeparator
  readonly finalNewline: boolean
}

export interface DecodedSource extends VbText, SourceLines {
  readonly format: SourceFormat
  readonly bom: boolean
  readonly assumed: boolean
  readonly interpretations: readonly Interpretation[]
}

export class SourceEncodingError extends Error {
  readonly codePoint: number
  readonly line: number
  readonly column: number

  constructor(text: string, offset: number, reason: string) {
    const codePoint = text.codePointAt(offset)!
    const position = text.slice(0, offset).split(/\r\n|\r|\n/)
    const line = position.length
    const column = position[line - 1].length + 1
    const unicode = codePoint.toString(16).toUpperCase().padStart(4, '0')
    super(`${reason} U+${unicode} (linha ${line}, coluna ${column}).`)
    this.name = 'SourceEncodingError'
    this.codePoint = codePoint
    this.line = line
    this.column = column
  }
}

const signatures = [
  { encoding: 'UTF-8', bom: Buffer.from([0xef, 0xbb, 0xbf]) },
  { encoding: 'UTF-16 LE', bom: Buffer.from([0xff, 0xfe]) },
  { encoding: 'UTF-16 BE', bom: Buffer.from([0xfe, 0xff]) },
] as const

const unicodeDecoders = {
  'UTF-8': new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }),
  'UTF-16 LE': new TextDecoder('utf-16le', { fatal: true, ignoreBOM: true }),
  'UTF-16 BE': new TextDecoder('utf-16be', { fatal: true, ignoreBOM: true }),
}
const legacyWindows1252 = new TextDecoder('windows-1252')
const windows1252Extension = [
  '€', null, '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', null, 'Ž', null,
  null, '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', null, 'ž', 'Ÿ',
]
const windows1252Bytes = new Map<string, number>()
windows1252Extension.forEach((character, index) => {
  if (character !== null) windows1252Bytes.set(character, index + 0x80)
})

// Keep textual whitespace. Other control codes, including NUL, are incompatible with editable sources.
const incompatibleControls = /[\x00-\x08\x0E-\x1F\x7F-\x9F]/
const isolatedSurrogate = /[\uD800-\uDFFF]/u
const eolNames = { '\r\n': 'CRLF', '\n': 'LF', '\r': 'CR' } as const

function identifySignature(bytes: Uint8Array) {
  return signatures.find(({ bom }) => bom.every((byte, index) => bytes[index] === byte))
}

export function describeSourceLines(text: string): SourceLines {
  const separators = (text.match(/\r\n|\r|\n/g) ?? []) as SourceSeparator[]
  const counts = new Map<SourceSeparator, number>()
  for (const separator of separators) counts.set(separator, (counts.get(separator) ?? 0) + 1)

  let preferredSeparator: SourceSeparator = '\r\n'
  let highestCount = 0
  for (const [separator, count] of counts) {
    if (count > highestCount) {
      preferredSeparator = separator
      highestCount = count
    }
  }

  return {
    eol: counts.size > 1 ? 'mixed' : eolNames[separators[0]] ?? 'none',
    separators,
    preferredSeparator,
    finalNewline: text.endsWith('\r') || text.endsWith('\n'),
  }
}

function decodeBody(bytes: Uint8Array, encoding: Encoding): string {
  if (encoding !== 'Windows-1252') return unicodeDecoders[encoding].decode(bytes)

  let text = ''
  for (const byte of bytes) {
    if (byte < 0x80 || byte >= 0xa0) {
      text += String.fromCharCode(byte)
    } else {
      const character = windows1252Extension[byte - 0x80]
      if (character === null) throw new Error('Byte indefinido em Windows-1252.')
      text += character
    }
  }
  return text
}

function encodeBody(text: string, encoding: Encoding): Buffer {
  if (encoding === 'UTF-8') return Buffer.from(text, 'utf8')
  if (encoding === 'UTF-16 LE') return Buffer.from(text, 'utf16le')
  if (encoding === 'UTF-16 BE') return Buffer.from(text, 'utf16le').swap16()

  const bytes = Buffer.alloc(text.length)
  for (let offset = 0; offset < text.length; offset += 1) {
    const unit = text.charCodeAt(offset)
    const byte = unit < 0x80 || (unit >= 0xa0 && unit <= 0xff) ? unit : windows1252Bytes.get(text[offset])
    if (byte === undefined) throw new SourceEncodingError(text, offset, 'Windows-1252 não representa')
    bytes[offset] = byte
  }
  return bytes
}

function decodeReversibly(bytes: Uint8Array, encoding: Encoding): string | undefined {
  let text: string
  try {
    text = decodeBody(bytes, encoding)
  } catch {
    return undefined
  }

  if (incompatibleControls.test(text) || !encodeBody(text, encoding).equals(bytes)) return undefined
  return text
}

export function decodeSource(bytes: Uint8Array, interpretation?: Interpretation): DecodedSource {
  const signature = identifySignature(bytes)
  if (signature) {
    if (interpretation !== undefined) throw new Error('A reinterpretação exige um fonte sem BOM.')
    const { encoding, bom } = signature
    const text = decodeReversibly(bytes.subarray(bom.length), encoding)
    if (text === undefined) throw new Error(`Conteúdo inválido ou binário para o BOM ${encoding}.`)
    return {
      text,
      encoding,
      format: { encoding, bom: Buffer.from(bom) },
      bom: true,
      assumed: false,
      interpretations: [],
      ...describeSourceLines(text),
    }
  }

  const candidates = new Map<Interpretation, string>()
  for (const encoding of ['Windows-1252', 'UTF-8'] as const) {
    const text = decodeReversibly(bytes, encoding)
    if (text !== undefined) candidates.set(encoding, text)
  }

  const interpretations = [...candidates.keys()]
  const encoding = interpretation ?? interpretations[0]
  const text = candidates.get(encoding)
  if (text === undefined) {
    if (interpretation !== undefined) throw new Error(`Conteúdo inválido para a interpretação ${interpretation}.`)
    throw new Error('Conteúdo inválido ou binário para Windows-1252 e UTF-8.')
  }

  return {
    text,
    encoding,
    format: { encoding, bom: Buffer.alloc(0) },
    bom: false,
    assumed: interpretation === undefined && interpretations.length > 1,
    interpretations,
    ...describeSourceLines(text),
  }
}

export function encodeSource(text: string, format: SourceFormat): Buffer {
  const { encoding, bom } = format
  const signature = signatures.find((candidate) => candidate.encoding === encoding)
  if (bom.length > 0 ? !signature?.bom.equals(bom) : encoding.startsWith('UTF-16')) {
    throw new Error(`BOM incompatível com o formato ${encoding}.`)
  }

  const surrogate = text.search(isolatedSurrogate)
  if (surrogate !== -1) throw new SourceEncodingError(text, surrogate, 'Sequência Unicode inválida em')
  const control = text.search(incompatibleControls)
  if (control !== -1) throw new SourceEncodingError(text, control, 'Caractere de controle incompatível')

  const body = encodeBody(text, encoding)
  if (bom.length === 0 && identifySignature(body)) {
    throw new SourceEncodingError(text, 0, 'O início do texto criaria um BOM a partir de')
  }
  if (decodeBody(body, encoding) !== text) throw new Error(`O texto não é reversível em ${encoding}.`)
  return bom.length > 0 ? Buffer.concat([bom, body]) : body
}

export function decodeVbText(bytes: Uint8Array): VbText {
  const signature = identifySignature(bytes)
  if (signature) {
    const { encoding, bom } = signature
    return { text: unicodeDecoders[encoding].decode(bytes.subarray(bom.length)), encoding }
  }

  try {
    return { text: unicodeDecoders['UTF-8'].decode(bytes), encoding: 'UTF-8' }
  } catch {
    return { text: legacyWindows1252.decode(bytes), encoding: 'Windows-1252' }
  }
}
