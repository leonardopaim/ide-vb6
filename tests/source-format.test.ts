import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { decodeSource, describeSourceLines, encodeSource, SourceEncodingError } from '../src/main/source-format.ts'
import { openWorkspace, readVbSource, readVbText } from '../src/main/vb6-project.ts'

test('recodifica fontes e arquivos vazios com a ordem de bytes e a assinatura originais', () => {
  const examples = [
    { hex: '80 93 e7 94', bom: '', encoding: 'Windows-1252', text: '€“ç”' },
    { hex: 'c4 81', bom: '', encoding: 'UTF-8', text: 'ā' },
    { hex: 'ef bb bf c3 a7', bom: 'ef bb bf', encoding: 'UTF-8', text: 'ç' },
    { hex: 'ff fe e7 00 3d d8 00 de', bom: 'ff fe', encoding: 'UTF-16 LE', text: 'ç😀' },
    { hex: 'fe ff 00 e7 d8 3d de 00', bom: 'fe ff', encoding: 'UTF-16 BE', text: 'ç😀' },
    { hex: 'ef bb bf', bom: 'ef bb bf', encoding: 'UTF-8', text: '' },
    { hex: 'ff fe', bom: 'ff fe', encoding: 'UTF-16 LE', text: '' },
    { hex: 'fe ff', bom: 'fe ff', encoding: 'UTF-16 BE', text: '' },
    { hex: '', bom: '', encoding: 'Windows-1252', text: '' },
  ]
  for (const example of examples) {
    const bytes = literalBytes(example.hex)
    const source = decodeSource(bytes)
    assert.equal(source.encoding, example.encoding, example.hex)
    assert.equal(source.text, example.text, example.hex)
    assert.equal(source.bom, Boolean(example.bom), example.hex)
    assert.deepEqual(source.format.bom, literalBytes(example.bom), example.hex)
    assert.deepEqual(encodeSource(source.text, source.format), bytes, example.hex)
  }
})

test('preserva U+FEFF no corpo após a assinatura inicial', () => {
  for (const hex of ['ef bb bf ef bb bf 41', 'ff fe ff fe 41 00', 'fe ff fe ff 00 41']) {
    const bytes = literalBytes(hex)
    const { text, format } = decodeSource(bytes)
    assert.equal(text, '\uFEFFA')
    assert.deepEqual(encodeSource(text, format), bytes)
  }
})

test('assume Windows-1252 em ASCII vazio ou puro e em C3 A7', () => {
  for (const [hex, expectedText] of [['', ''], ['41 42 43', 'ABC'], ['c3 a7', 'Ã§']]) {
    const bytes = literalBytes(hex)
    const source = decodeSource(bytes)
    assert.equal(source.text, expectedText)
    assert.equal(source.encoding, 'Windows-1252')
    assert.equal(source.assumed, true)
    assert.deepEqual(source.interpretations, ['Windows-1252', 'UTF-8'])
    assert.deepEqual(encodeSource(source.text, source.format), bytes)
  }
  const ascii = decodeSource(literalBytes('41'))
  assert.deepEqual(encodeSource('Aç', ascii.format), literalBytes('41 e7'))
})

test('só permite reinterpretação reversível em arquivos sem BOM', () => {
  const withoutBom = literalBytes('c3 a7')
  const reopened = decodeSource(withoutBom, 'UTF-8')
  assert.equal(reopened.text, 'ç')
  assert.equal(reopened.encoding, 'UTF-8')
  assert.equal(reopened.assumed, false)
  assert.equal(reopened.bom, false)
  assert.deepEqual(encodeSource(reopened.text, reopened.format), withoutBom)
  assert.deepEqual(encodeSource('çá', reopened.format), literalBytes('c3 a7 c3 a1'))
  assert.equal(decodeSource(withoutBom, 'Windows-1252').assumed, false)

  const ansi = literalBytes('e7')
  const source = decodeSource(ansi)
  assert.equal(source.text, 'ç')
  assert.equal(source.assumed, false)
  assert.deepEqual(source.interpretations, ['Windows-1252'])
  assert.throws(() => decodeSource(ansi, 'UTF-8'), /UTF-8/)
  assert.throws(() => decodeSource(literalBytes('c4 81'), 'Windows-1252'), /Windows-1252/)
  assert.throws(() => decodeSource(literalBytes('ef bb bf 41'), 'UTF-8'), /BOM/)
})

test('preserva bytes fora da palavra editada, inclusive espaços, atributos e acento combinante', () => {
  const bytes = literalBytes('ef bb bf 41 74 74 72 69 62 75 74 65 20 58 20 3d 20 22 41 22 0d 0a 09 27 20 65 cc 81 20 20 0a 41 0d')
  const source = decodeSource(bytes)
  assert.equal(source.text, 'Attribute X = "A"\r\n\t\' e\u0301  \nA\r')
  assert.deepEqual(encodeSource(source.text.replace('X', 'YZ'), source.format),
    literalBytes('ef bb bf 41 74 74 72 69 62 75 74 65 20 59 5a 20 3d 20 22 41 22 0d 0a 09 27 20 65 cc 81 20 20 0a 41 0d'))
})

test('descreve CRLF, LF, CR, ordem, predominância, desempate e quebra final', () => {
  for (const [text, eol, preferredSeparator, finalNewline] of [
    ['A', 'none', '\r\n', false],
    ['A\r\nB\r\n', 'CRLF', '\r\n', true],
    ['A\nB', 'LF', '\n', false],
    ['A\rB\r', 'CR', '\r', true],
    ['A\r\nB\nC\nD\rE', 'mixed', '\n', false],
    ['A\rB\r\nC\n', 'mixed', '\r', true],
  ] as const) {
    const lines = describeSourceLines(text)
    assert.equal(lines.eol, eol)
    assert.equal(lines.preferredSeparator, preferredSeparator)
    assert.equal(lines.finalNewline, finalNewline)
  }
  assert.deepEqual(decodeSource(literalBytes('41 0d 0a 42 0a 43 0d')).separators, ['\r\n', '\n', '\r'])
})

test('preserva a ausência de quebra final e permite edição explícita da última quebra', () => {
  const { text, format, preferredSeparator } = decodeSource(literalBytes('41 0d 0a 42 0a 43'))
  assert.deepEqual(encodeSource(text.replace('B', 'D'), format), literalBytes('41 0d 0a 44 0a 43'))
  assert.deepEqual(encodeSource(text + preferredSeparator, format), literalBytes('41 0d 0a 42 0a 43 0d 0a'))
})

test('mantém CRLF, LF e CR em uma alteração localizada com euro e aspas tipográficas', () => {
  for (const [before, after] of [
    ['80 0d 0a 93 58 94 0d 0a', '80 0d 0a 93 e7 94 0d 0a'],
    ['80 0a 93 58 94 0a', '80 0a 93 e7 94 0a'],
    ['80 0d 93 58 94 0d', '80 0d 93 e7 94 0d'],
  ]) {
    const { text, format } = decodeSource(literalBytes(before))
    assert.deepEqual(encodeSource(text.replace('X', 'ç'), format), literalBytes(after))
  }
})

test('recusa emoji em Windows-1252 com código Unicode, linha e coluna', () => {
  const { format } = decodeSource(literalBytes('80 93 e7 94'))
  assert.throws(() => encodeSource('€“ç”\r\nA\rB\nX😀', format), (error) => {
    assert.ok(error instanceof SourceEncodingError)
    assert.equal(error.codePoint, 0x1f600)
    assert.equal(error.line, 4)
    assert.equal(error.column, 2)
    assert.match(error.message, /U\+1F600/)
    return true
  })
})

test('recusa BOM com corpo malformado e conteúdo binário', () => {
  for (const hex of ['ef bb bf c3', 'ef bb bf ed a0 80', 'ff fe 41', 'ff fe 00 d8', 'fe ff dc 00',
    'ef bb bf 41 00', 'ff fe 00 00', '41 00 42', '41 1b 42', '81']) {
    assert.throws(() => decodeSource(literalBytes(hex)), /inválid|binári/i, hex)
  }
})

test('recusa surrogates isolados e descreve sua posição em unidades UTF-16', () => {
  for (const hex of ['e7', 'c4 81', 'ef bb bf', 'ff fe', 'fe ff']) {
    const { format } = decodeSource(literalBytes(hex))
    assert.throws(() => encodeSource('X\r\nY\uD800', format), {
      codePoint: 0xd800, line: 2, column: 2,
    })
    assert.throws(() => encodeSource('X\uDC00', format), { codePoint: 0xdc00, line: 1, column: 2 })
  }
  const utf8 = decodeSource(literalBytes('c4 81'))
  assert.throws(() => encodeSource('😀\uD800', utf8.format), { codePoint: 0xd800, line: 1, column: 3 })
})

test('recusa texto que criaria uma nova assinatura em um fonte sem BOM', () => {
  const bytes = literalBytes('41')
  for (const [text, encoding] of [['\uFEFFA', 'UTF-8'], ['ï»¿A', 'Windows-1252'], ['ÿþA', 'Windows-1252']] as const) {
    const { format } = decodeSource(bytes, encoding)
    assert.throws(() => encodeSource(text, format), /BOM/)
  }
})

test('lê fontes por interpretação selecionada e preserva a prioridade de caminhos do manifesto', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-source-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'ç.bas')
  const projectPath = join(root, 'Projeto.vbp')
  await writeFile(projectPath, 'Type=Exe\nModule=Rotina; ç.bas')
  const original = literalBytes('c3 a7')
  await writeFile(path, original)

  assert.equal((await openWorkspace(projectPath)).projects[0].files[0].path, path)
  assert.deepEqual(await readVbText(path), { text: 'ç', encoding: 'UTF-8' })
  assert.equal((await readVbSource(path)).text, 'Ã§')
  assert.equal((await readVbSource(path, 'UTF-8')).text, 'ç')
  assert.deepEqual(await readFile(path), original)
})

function literalBytes(hex: string): Buffer {
  return Buffer.from(hex.replaceAll(' ', ''), 'hex')
}
