import { randomUUID } from 'node:crypto'
import type { BigIntStats } from 'node:fs'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { dirname, extname, isAbsolute, parse, resolve } from 'node:path'
import type { Interpretation, SaveFailure, SaveRequest, SaveResult, SourceDocument } from '../shared/workspace.ts'
import { decodeSource, describeSourceLines, encodeSource, SourceEncodingError } from './source-format.ts'
import type { SourceFormat } from './source-format.ts'
import type { SearchSource } from '../shared/search.ts'

type Replace = (path: string, bytes: Buffer, check: () => Promise<void>) => Promise<void>
type StoreErrorCode = 'conflict' | 'forbidden'

interface Target {
  canonical: string
  links: string[]
  stat: BigIntStats
}

interface Snapshot extends Target {
  bytes: Buffer
}

interface Revision {
  token: string
  path: string
  format: SourceFormat
  snapshot: Snapshot
  stale: boolean
}

const sourceExtensions = new Set(['.bas', '.cls', '.frm', '.ctl', '.dsr'])
const missingTargetCodes = new Set(['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP'])
const changedMessage = 'O fonte mudou desde a leitura. Reabra o arquivo antes de salvar novamente.'
const accessMessage = 'Sem permissão para editar este fonte.'

class StoreError extends Error {
  readonly code: StoreErrorCode

  constructor(code: StoreErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export class SourceStore {
  private readonly documentKeys = new Map<string, string>()
  private readonly revisions = new Map<string, Revision>()
  private readonly pending = new Map<string, Promise<void>>()
  private readonly replace: Replace

  constructor(replace: Replace) {
    this.replace = replace
  }

  async read(id: string, path: string, interpretation?: Interpretation): Promise<SourceDocument> {
    return this.readStable(id, path, (snapshot, documentKey, sourcePath) => {
      const { text, encoding, bom, assumed, eol, format } = decodeSource(snapshot.bytes, interpretation)
      const revision = randomUUID()
      this.revisions.set(id, { token: revision, path: sourcePath, snapshot, format, stale: false })
      return { text, encoding, bom, assumed, eol, revision, documentKey }
    })
  }

  async inspectSource(id: string, path: string): Promise<SearchSource> {
    return this.readStable(id, path, (snapshot, documentKey) => ({
      documentKey,
      text: decodeSource(snapshot.bytes).text,
    }))
  }

  private async readStable<T>(id: string, path: string,
    accept: (snapshot: Snapshot, key: string, sourcePath: string) => T): Promise<T> {
    requireSourcePath(path)
    const sourcePath = resolve(path)
    let target = await inspectTarget(sourcePath)

    // A replacement can change the file identity while this read is queued.
    for (;;) {
      const expected = target
      const result = await this.exclusive(id, expected, async () => {
        const current = await inspectTarget(sourcePath)
        if (!sameRoute(expected, current) || identity(expected.stat) !== identity(current.stat)) {
          return { retry: current }
        }
        const snapshot = await readSnapshot(sourcePath, current)
        // Atomic replacement changes the file identity, but the open tab follows its destination.
        const destination = canonicalKey(snapshot.canonical)
        let documentKey = this.documentKeys.get(destination)
        if (!documentKey) {
          documentKey = randomUUID()
          this.documentKeys.set(destination, documentKey)
        }
        return { value: accept(snapshot, documentKey, sourcePath) }
      })
      if (!result.retry) return result.value
      target = result.retry
    }
  }

  async save(request: SaveRequest): Promise<SaveResult> {
    if (!validRequest(request)) {
      return { ok: false, code: 'invalid', message: 'A solicitação de salvamento é inválida.' }
    }
    const { id, revision, text } = request
    const base = this.revisions.get(id)
    if (!base) return { ok: false, code: 'forbidden', message: 'Leia o fonte neste catálogo antes de salvar.' }

    try {
      return await this.exclusive(id, base.snapshot, async () => {
        if (base.stale || base.token !== revision || this.revisions.get(id) !== base) {
          throw new StoreError('conflict', changedMessage)
        }
        const bytes = encodeSource(text, base.format)
        const { eol } = describeSourceLines(text)
        const check = async () => {
          const current = await verifyTarget(base)
          if (!base.snapshot.bytes.equals(current.bytes)) {
            throw new StoreError('conflict', changedMessage)
          }
          if ((current.stat.mode & 0o222n) === 0n) throw new StoreError('forbidden', accessMessage)
        }

        await check()
        if (bytes.equals(base.snapshot.bytes)) return { ok: true, revision, written: false, eol }

        // The callback must await check immediately before replacing the canonical target.
        await this.replace(base.snapshot.canonical, bytes, check)
        for (const current of this.revisions.values()) {
          if (current.snapshot.canonical === base.snapshot.canonical ||
              identity(current.snapshot.stat) === identity(base.snapshot.stat)) {
            current.stale = true
          }
        }

        const saved = await verifyTarget(base, true)
        if (!saved.bytes.equals(bytes)) {
          throw new StoreError('conflict', changedMessage)
        }
        const next = randomUUID()
        this.revisions.set(id, { ...base, token: next, snapshot: saved, stale: false })
        return { ok: true, revision: next, written: true, eol }
      })
    } catch (error) {
      return saveFailure(error)
    }
  }

  private async exclusive<T>(id: string, target: Target, operation: () => Promise<T>): Promise<T> {
    const canonical = canonicalKey(target.canonical)
    const keys = [`id:${id}`, `path:${canonical}`, `file:${identity(target.stat)}`]
    const previous = keys.map((key) => this.pending.get(key))
    let release!: () => void
    const promise = new Promise<void>((resolve) => { release = resolve })
    for (const key of keys) this.pending.set(key, promise)

    await Promise.all(previous)
    try {
      return await operation()
    } finally {
      for (const key of keys) {
        if (this.pending.get(key) === promise) this.pending.delete(key)
      }
      release()
    }
  }
}

export function validRequest(request: unknown): request is SaveRequest {
  if (typeof request !== 'object' || request === null || Array.isArray(request)) return false
  const { id, revision, text } = request as Partial<SaveRequest>
  return Reflect.ownKeys(request).length === 3 && ['id', 'revision', 'text'].every((key) => Object.hasOwn(request, key)) &&
    typeof id === 'string' && id.length > 0 && typeof revision === 'string' && revision.length > 0 && typeof text === 'string'
}

function requireSourcePath(path: string): void {
  if (!isAbsolute(path) || !sourceExtensions.has(extname(path).toLowerCase()) ||
      (process.platform === 'win32' && path.slice(parse(path).root.length).includes(':'))) {
    throw new StoreError('forbidden', 'O destino não é um fonte VB6 editável.')
  }
}

function canonicalKey(path: string): string {
  return process.platform === 'win32' ? path.toLowerCase() : path
}

function identity(stat: BigIntStats): string {
  return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`
}

function sameRoute(first: Target, second: Target): boolean {
  return first.canonical === second.canonical && first.links.length === second.links.length &&
    first.links.every((link, index) => link === second.links[index])
}

function unchanged(first: BigIntStats, second: BigIntStats): boolean {
  return identity(first) === identity(second) && first.size === second.size &&
    first.mtimeNs === second.mtimeNs && first.ctimeNs === second.ctimeNs
}

async function inspectTarget(path: string): Promise<Target> {
  const canonical = await realpath(path)
  if (!sourceExtensions.has(extname(canonical).toLowerCase())) {
    throw new StoreError('conflict', 'O destino resolvido não é um fonte VB6 editável.')
  }
  const stat = await lstat(canonical, { bigint: true })
  if (!stat.isFile()) throw new StoreError('conflict', 'O destino precisa ser um arquivo comum.')

  const links: string[] = []
  for (let entry = path; entry !== dirname(entry); entry = dirname(entry)) {
    const link = await lstat(entry, { bigint: true })
    if (link.isSymbolicLink()) links.push(`${entry}:${identity(link)}`)
  }
  return { canonical, links, stat }
}

async function verifyTarget(base: Revision, replaced = false): Promise<Snapshot> {
  try {
    const current = await inspectTarget(base.path)
    if (!sameRoute(base.snapshot, current) || (!replaced && identity(base.snapshot.stat) !== identity(current.stat))) {
      throw new StoreError('conflict', changedMessage)
    }
    return await readSnapshot(base.path, current)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code
    if (code && missingTargetCodes.has(code)) throw new StoreError('conflict', changedMessage)
    throw error
  }
}

async function readSnapshot(path: string, target: Target): Promise<Snapshot> {
  const file = await open(target.canonical, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
  let bytes: Buffer
  let afterRead: BigIntStats
  try {
    const beforeRead = await file.stat({ bigint: true })
    if (!beforeRead.isFile() || !unchanged(target.stat, beforeRead)) {
      throw new StoreError('conflict', changedMessage)
    }
    bytes = await file.readFile()
    afterRead = await file.stat({ bigint: true })
  } finally {
    await file.close()
  }

  const current = await inspectTarget(path)
  if (!sameRoute(target, current) || !unchanged(target.stat, afterRead) || !unchanged(afterRead, current.stat)) {
    throw new StoreError('conflict', changedMessage)
  }
  return { ...current, bytes }
}

function saveFailure(error: unknown): SaveFailure {
  if (error instanceof SourceEncodingError) {
    return { ok: false, code: 'unrepresentable', message: error.message, line: error.line, column: error.column }
  }
  if (error instanceof StoreError) return { ok: false, code: error.code, message: error.message }
  const code = (error as NodeJS.ErrnoException | null)?.code
  if (code === 'conflict') return { ok: false, code: 'conflict', message: changedMessage }
  if (code === 'forbidden' || code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
    return { ok: false, code: 'forbidden', message: accessMessage }
  }
  return { ok: false, code: 'io', message: 'Não foi possível salvar o fonte. O texto continua disponível para nova tentativa.' }
}
