import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openWorkspace } from '../src/main/vb6-project.ts'
import { buildExe, compilerPath, configureCompiler } from '../src/main/vb6-build.ts'
import { buildTarget } from '../src/shared/build-target.ts'

async function fixture() {
  // O TEMP do Windows pode conter um alias. O seletor exige o caminho canônico.
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'ide vb6 & build-')))
  const exe = join(dir, 'VB6.EXE')
  const project = join(dir, 'Teste & A.vbp')
  const group = join(dir, 'Teste.vbg')
  const manifest = 'Type=Exe\r\nName="Teste"\r\nExeName32="App.exe"\r\nPath32="..\\antigo"'
  await writeFile(project, manifest)
  await writeFile(join(dir, 'Lib.vbp'), 'Type=OleDll')
  await writeFile(group, 'VBGROUP 5.0\nProject=Lib.vbp\nStartupProject=Teste & A.vbp')
  const bytes = Buffer.alloc(512)
  bytes.write('MZ')
  bytes.writeUInt32LE(80, 60)
  bytes.write('PE\0\0', 80)
  bytes.set([0xbd, 4, 0xef, 0xfe, 0, 0, 1, 0, 0, 0, 6, 0], 120)
  bytes.write('Microsoft Corporation\0Visual Basic\0VB6.EXE\0', 160, 'utf16le')
  await writeFile(exe, bytes)
  await configureCompiler(dir, exe)
  const workspace = await openWorkspace(group)
  const target = buildTarget(workspace)!
  return { dir, exe, project, manifest, workspace, target }
}

test('VB6 configurado persiste e /MAKE usa apenas o projeto inicial e uma pasta nova', async () => {
  const { dir, exe, project, target, manifest } = await fixture()
  assert.equal(await compilerPath(dir), exe)
  assert.equal(target.path, project)
  const run = async (tool: string, args: string[]) => {
    assert.equal(tool, exe)
    assert.deepEqual(args.slice(0, 3), ['/MAKE', project, '/outdir'])
    assert.equal(args[4], '/out')
    assert.equal(args[5], join(args[3], 'build.log'))
    await writeFile(join(args[3], 'App.exe'), 'MZteste')
  }
  const first = await buildExe(dir, target, run)
  assert.notEqual(first, await buildExe(dir, target, run))
  assert.equal(await readFile(first, 'utf8'), 'MZteste')
  assert.equal(await readFile(project, 'utf8'), manifest)
})

test('rejeita grupos sem inicial único, DLL, saída arbitrária e manifesto alterado', async () => {
  const { workspace, dir, project, target, manifest } = await fixture()
  for (const startup of [true, false]) {
    assert.equal(buildTarget({ ...workspace, projects: workspace.projects.map(p => ({ ...p, startup })) }), undefined)
  }
  for (const text of ['Type=OleDll', 'Type=Exe\nExeName32="..\\evil.exe"', 'Type=Exe\nExeName32="x.exe:ads"', 'Type=Exe\nExeName32=bad.exe\nExeName32=a.exe']) {
    await writeFile(project, text)
    assert.equal(buildTarget(await openWorkspace(project)), undefined)
  }
  await writeFile(project, manifest + '\nForm=A.frm')
  let ran = false
  await assert.rejects(buildExe(dir, target, async () => { ran = true }), /mudou/)
  assert.equal(ran, false)
})

test('recusa compilador trocado, falha do processo e saída ausente ou inválida', async () => {
  const { dir, exe, target } = await fixture()
  await assert.rejects(configureCompiler(dir, join(dir, 'outro.exe')))
  await assert.rejects(buildExe(dir, target, async () => {}), /EXE/)
  await assert.rejects(buildExe(dir, target, async () => { throw Error('erro') }), /compila/i)
  await assert.rejects(buildExe(dir, target, async (_, args) => {
    await writeFile(join(args[3], 'App.exe'), 'inválido')
  }), /EXE/)
  await writeFile(exe, 'trocado')
  let ran = false
  await assert.rejects(buildExe(dir, target, async () => { ran = true }))
  assert.equal(ran, false)
})
