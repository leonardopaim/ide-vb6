import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { openWorkspace, readVbText } from '../src/main/vb6-project.ts'

test('abre componentes VB6 e preserva acentos do Windows-1252 e quebras CRLF', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-test-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'Módulos'))
  const projectPath = join(root, 'Demo.vbp')
  const modulePath = join(root, 'Módulos', 'Rotinas.bas')
  await writeFile(projectPath, Buffer.from([
    'Type=Exe',
    'Form=Principal.frm',
    'Module=Rotinas; Módulos\\Rotinas.bas',
    'Class=Cliente; Cliente.cls',
    'UserControl=Botao.ctl',
    'Designer=Relatorio.dsr',
    'Name="Demonstração"',
    'Reference=*\\G{EXEMPLO}#1.0#0#Componente.tlb',
    '[Extensibility]',
    'Class=Configuracao; Ignorar.cls',
  ].join('\r\n'), 'latin1'))
  const original = Buffer.from("' Preço: \x80 50\r\nOption Explicit\r\n", 'latin1')
  await writeFile(modulePath, original)

  const { projects } = await openWorkspace(projectPath)

  assert.equal(projects[0].name, 'Demonstração')
  assert.deepEqual(projects[0].files.map(({ kind, name }) => [kind, name]), [
    ['Formulário', 'Principal.frm'],
    ['Módulo', 'Rotinas'],
    ['Classe', 'Cliente'],
    ['Controle', 'Botao.ctl'],
    ['Designer', 'Relatorio.dsr'],
  ])
  assert.equal(projects[0].files[1].path, modulePath)
  assert.deepEqual(await readVbText(modulePath), {
    text: "' Preço: € 50\r\nOption Explicit\r\n",
    encoding: 'Windows-1252',
  })
  assert.deepEqual(await readFile(modulePath), original)
})

test('abre grupo com projetos relativos, projeto de inicialização e um caminho ausente', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-test-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const groupFolder = join(root, 'Grupo')
  await mkdir(groupFolder)
  await writeFile(join(root, 'Compartilhado.vbp'), 'Type=OleDll\nName="Compartilhado"')
  await writeFile(join(groupFolder, 'Aplicacao.vbp'), 'Type=Exe\nName="Aplicacao"')
  const group = join(groupFolder, 'Solução.vbg')
  await writeFile(group, [
    'VBGROUP 5.0',
    'Project=..\\Compartilhado.vbp',
    'StartupProject="Aplicacao.vbp"',
    'Project=.\\Aplicacao.vbp',
    'Project=Ausente.vbp',
  ].join('\r\n'))

  const workspace = await openWorkspace(group)

  assert.equal(workspace.name, 'Solução')
  assert.deepEqual(workspace.projects.map(({ name, startup }) => [name, startup]), [
    ['Compartilhado', false],
    ['Aplicacao', true],
  ])
  assert.deepEqual(workspace.issues.map(({ path }) => path), [join(groupFolder, 'Ausente.vbp')])
})

test('recusa arquivo que não é um manifesto VB6', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-test-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'Inválido.vbp')
  await writeFile(path, 'Option Explicit')

  await assert.rejects(openWorkspace(path), /manifesto VB6/)
})

test('lê UTF-8 e UTF-16 com BOM sem mostrar a marca no editor', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'ide-vb-test-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'Unicode.bas')
  const text = "' Ação em um módulo\r\n"
  const wide = Buffer.from(text, 'utf16le')
  const examples = [
    { bom: [0xef, 0xbb, 0xbf], bytes: Buffer.from(text, 'utf8'), encoding: 'UTF-8' },
    { bom: [0xff, 0xfe], bytes: wide, encoding: 'UTF-16 LE' },
    { bom: [0xfe, 0xff], bytes: Buffer.from(wide).swap16(), encoding: 'UTF-16 BE' },
  ]

  for (const example of examples) {
    await writeFile(path, Buffer.concat([Buffer.from(example.bom), example.bytes]))
    assert.deepEqual(await readVbText(path), { text, encoding: example.encoding })
  }
})
