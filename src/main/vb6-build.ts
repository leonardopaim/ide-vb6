import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdtemp, open, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { buildTarget, type BuildTarget } from '../shared/build-target.ts'
import { openWorkspace } from './vb6-project.ts'

type Runner = (tool: string, args: string[]) => Promise<void>

function settings(dir: string) {
  return join(dir, 'vb6-compiler.json')
}

async function identify(path: string) {
  if (!isAbsolute(path) || /^[\\/]{2}/.test(path) || basename(path).toLowerCase() !== 'vb6.exe' ||
      !(await lstat(path)).isFile() || (await realpath(path)).toLowerCase() !== path.toLowerCase()) {
    throw Error('Selecione o VB6.EXE local da instalação original.')
  }
  const bytes = await readFile(path)
  const pe = bytes.length >= 64 ? bytes.readUInt32LE(60) : 0
  const version = bytes.indexOf(Buffer.from([0xbd, 0x04, 0xef, 0xfe, 0, 0, 1, 0]))
  // VS_FIXEDFILEINFO.dwFileVersionMS identifica a versão principal do VB6.
  if (bytes.toString('ascii', 0, 2) !== 'MZ' || bytes.toString('ascii', pe, pe + 4) !== 'PE\0\0' ||
      version < 0 || version + 12 > bytes.length || bytes.readUInt16LE(version + 10) !== 6 ||
      !bytes.includes(Buffer.from('Microsoft Corporation', 'utf16le')) ||
      !bytes.includes(Buffer.from('Visual Basic', 'utf16le'))) {
    throw Error('O arquivo não foi reconhecido como Microsoft Visual Basic.')
  }
  return { path, hash: createHash('sha256').update(bytes).digest('hex') }
}

export async function configureCompiler(dir: string, path: string) {
  const choice = await identify(path)
  const temp = join(dir, randomUUID() + '.tmp')
  await writeFile(temp, JSON.stringify(choice), { flag: 'wx' })
  await rename(temp, settings(dir))
  return choice.path
}

async function configured(dir: string) {
  try {
    const saved = JSON.parse(await readFile(settings(dir), 'utf8'))
    if (typeof saved?.path === 'string' && typeof saved.hash === 'string') return saved
  } catch {
    // A opção de escolher novamente permanece disponível.
  }
}

export async function compilerPath(dir: string): Promise<string | null> {
  return (await configured(dir))?.path ?? null
}

const runCompiler: Runner = async (tool, args) => {
  await promisify(execFile)(tool, args, {
    cwd: dirname(args[1]), shell: false, windowsHide: true, timeout: 600_000,
  })
}

export async function buildExe(dir: string, target: BuildTarget, run: Runner = runCompiler): Promise<string> {
  const saved = await configured(dir)
  const tool = saved && await identify(saved.path).catch(() => undefined)
  if (!tool || saved.hash !== tool.hash) throw Error('Selecione novamente o VB6.EXE original.')
  const current = buildTarget(await openWorkspace(target.path))
  if (!current || current.build.revision !== target.build.revision ||
      (await realpath(target.path)).toLowerCase() !== target.path.toLowerCase()) {
    throw Error('O projeto mudou. Abra-o novamente antes de compilar.')
  }

  // Cada execução recebe uma pasta vazia. Não confundir um EXE anterior com sucesso.
  const output = await mkdtemp(join(dir, 'VB6-'))
  const log = join(output, 'build.log')
  try {
    await run(tool.path, ['/MAKE', target.path, '/outdir', output, '/out', log])
  } catch {
    throw Error('Falha ao compilar ou tempo esgotado. Confira o VB6 e o relatório, se disponível, em ' + log)
  }
  const files = (await readdir(output)).filter(name => extname(name).toLowerCase() === '.exe')
  const failure = Error('O VB6 não gerou um EXE válido. Consulte ' + log)
  if (files.length !== 1 || !(await lstat(output)).isDirectory()) throw failure
  const artifact = join(output, files[0])
  const info = await lstat(artifact)
  if (!info.isFile() || info.nlink !== 1 ||
      (await realpath(artifact)).toLowerCase() !== artifact.toLowerCase()) throw failure
  const file = await open(artifact, 'r')
  try {
    const header = Buffer.alloc(2)
    await file.read(header, 0, 2, 0)
    if (header.toString() !== 'MZ') throw failure
  } finally {
    await file.close()
  }
  return artifact
}
