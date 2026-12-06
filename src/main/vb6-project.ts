import { open } from 'node:fs/promises'
import { basename, dirname, extname, resolve, sep } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import type { Interpretation, Project, SourceFile, SourceKind, VbText, Workspace, WorkspaceIssue } from '../shared/workspace.ts'
import { decodeSource, decodeVbText } from './source-format.ts'
import type { DecodedSource } from './source-format.ts'

interface Component {
  kind: SourceKind
  extension: string
  named?: boolean
}

const components = new Map<string, Component>([
  ['form', { kind: 'Formulário', extension: '.frm' }],
  ['module', { kind: 'Módulo', extension: '.bas', named: true }],
  ['class', { kind: 'Classe', extension: '.cls', named: true }],
  ['usercontrol', { kind: 'Controle', extension: '.ctl' }],
  ['designer', { kind: 'Designer', extension: '.dsr' }],
])

async function readVbBytes(path: string): Promise<Buffer> {
  const file = await open(path, 'r')
  try {
    if (!(await file.stat()).isFile()) throw new Error('O caminho não é um arquivo.')
    return await file.readFile()
  } finally {
    await file.close()
  }
}

export async function readVbText(path: string): Promise<VbText> {
  return decodeVbText(await readVbBytes(path))
}

export async function readVbSource(path: string, interpretation?: Interpretation): Promise<DecodedSource> {
  return decodeSource(await readVbBytes(path), interpretation)
}

function unquote(value: string): string {
  const trimmed = value.trim()
  return trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed
}

function resolveReference(manifest: string, value: string, extension: string): string {
  const path = unquote(value).replaceAll(/[\\/]/g, sep)
  if (!path || path.startsWith(sep + sep) || path.includes('\0') || path.replace(/^[a-z]:[\\/]/i, '').includes(':')) {
    throw new Error('O manifesto precisa indicar um caminho de arquivo local.')
  }
  if (extname(path).toLowerCase() !== extension) {
    throw new Error(`O caminho precisa indicar um arquivo ${extension}.`)
  }
  return resolve(dirname(manifest), path)
}

function manifestEntries(text: string): [string, string][] {
  const entries: [string, string][] = []
  for (const line of text.split(/\r\n|\n|\r/)) {
    if (line.trimStart().startsWith('[')) break
    const match = /^\s*([a-z][a-z0-9]*)\s*=\s*(.*)$/i.exec(line)
    if (match) entries.push([match[1].toLowerCase(), match[2]])
  }
  return entries
}

function parseProject(path: string, text: string, startup: boolean, issues: WorkspaceIssue[]): Project {
  const entries = manifestEntries(text)
  if (!entries.some(([key, value]) => key === 'type' && value.trim())) {
    throw new Error('O arquivo não é um manifesto VB6 válido.')
  }

  const files: SourceFile[] = []
  for (const [key, value] of entries) {
    const component = components.get(key)
    if (!component) continue

    const separator = component.named ? value.indexOf(';') : -1
    const label = separator < 0 ? '' : unquote(value.slice(0, separator))
    const reference = value.slice(separator + 1)
    try {
      const sourcePath = resolveReference(path, reference, component.extension)
      files.push({
        id: randomUUID(),
        kind: component.kind,
        name: label || basename(sourcePath),
        path: sourcePath,
      })
    } catch (error) {
      issues.push({ path: reference.trim(), message: describeError(error) })
    }
  }
  const name = entries.find(([key]) => key === 'name')?.[1] ?? ''
  const types = entries.filter(([key]) => key === 'type')
  const outputs = entries.filter(([key]) => key === 'exename32' || key === 'exename')
  const output = unquote(outputs[0]?.[1] ?? basename(path, extname(path)) + '.exe')
  const safe = /^[^<>:"/\\|?*\x00-\x1f]+\.exe$/i.test(output) &&
    !/^(?:con|prn|aux|nul|com\d|lpt\d)\./i.test(output)
  const build = types.length === 1 && /^exe$/i.test(types[0][1].trim()) && outputs.length <= 1 && safe
    ? { id: randomUUID(), revision: createHash('sha256').update(text).digest('hex') } : undefined
  return { name: unquote(name) || basename(path, extname(path)), path, startup, files, build }
}

function describeError(error: unknown): string {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  if (code === 'ENOENT') return 'Arquivo não encontrado.'
  if (code === 'EACCES' || code === 'EPERM') return 'Sem permissão para ler o arquivo.'
  return error instanceof Error ? error.message : 'Falha ao abrir o arquivo.'
}

export async function openWorkspace(path: string): Promise<Workspace> {
  const extension = extname(path)
  const format = extension.toLowerCase()
  if (format !== '.vbp' && format !== '.vbg') throw new Error('Selecione um arquivo .vbp ou .vbg.')
  if (path.startsWith('\\\\') || path.startsWith('//')) throw new Error('Selecione um arquivo local.')

  const { text } = await readVbText(path)
  const issues: WorkspaceIssue[] = []
  if (format === '.vbp') {
    const project = parseProject(path, text, false, issues)
    return { name: project.name, path, projects: [project], issues }
  }

  if (!/^\s*VBGROUP[ \t]+\d+\.\d+/i.test(text)) {
    throw new Error('O arquivo não é um manifesto VB6 válido.')
  }
  const members = new Map<string, { path: string; startup: boolean }>()
  for (const [key, value] of manifestEntries(text)) {
    if (key !== 'project' && key !== 'startupproject') continue
    try {
      const projectPath = resolveReference(path, value, '.vbp')
      const identifier = process.platform === 'win32' ? projectPath.toLowerCase() : projectPath
      const startup = key === 'startupproject'
      const existing = members.get(identifier)
      if (existing) existing.startup ||= startup
      else members.set(identifier, { path: projectPath, startup })
    } catch (error) {
      issues.push({ path: value.trim(), message: describeError(error) })
    }
  }
  const projects: Project[] = []
  for (const member of members.values()) {
    try {
      const source = await readVbText(member.path)
      projects.push(parseProject(member.path, source.text, member.startup, issues))
    } catch (error) {
      issues.push({ path: member.path, message: describeError(error) })
    }
  }
  return { name: basename(path, extension), path, projects, issues }
}
