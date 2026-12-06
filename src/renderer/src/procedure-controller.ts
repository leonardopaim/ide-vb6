import { onScopeDispose, shallowRef, watch } from 'vue'
import { buildProcedureIndex, contextAt } from './procedure-index.ts'
import { scanProcedures } from './procedure-scanner.ts'
import { DECLARATIONS_TARGET_ID, type CodeViewerProcedureMethods, type DocumentStamp,
  type ProcedureContext, type ProcedureCursorEvent, type ProcedureIndex,
  type ProcedureNavigationRequest } from './procedure-types.ts'
import type { OpenTab } from './tab-session.ts'

interface Options {
  tabs(): readonly OpenTab[]
  active(): OpenTab | undefined
  viewer(): CodeViewerProcedureMethods | undefined
  locked(): boolean
  scan?: typeof scanProcedures
}

export function stampOf(tab: OpenTab): DocumentStamp {
  return { key: tab.key, generation: tab.generation, editVersion: tab.document.editVersion }
}

export function sameStamp(a: DocumentStamp, b: DocumentStamp): boolean {
  return a.key === b.key && a.generation === b.generation && a.editVersion === b.editVersion
}

export function createProcedureController(options: Options) {
  const index = shallowRef<ProcedureIndex | null>(null)
  const context = shallowRef<ProcedureContext | null>(null)
  const cache = new Map<string, ProcedureIndex>()
  let current: DocumentStamp | undefined
  let position = { lineNumber: 1, column: 1 }
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    clearTimeout(timer)
    timer = undefined
  }

  function syncContext() {
    // Mesmo em (Declarações), o próximo movimento encerra um filtro manual.
    context.value = index.value && { ...contextAt(index.value, position) }
  }

  function refresh(stamp: DocumentStamp) {
    const tab = options.active()
    if (!tab || !current || !sameStamp(stamp, current) || !sameStamp(stamp, stampOf(tab))) return false
    cancel()
    const cached = cache.get(tab.key)
    if (cached && sameStamp(cached.stamp, stamp)) {
      index.value = cached
    } else {
      const input = { stamp, text: tab.document.text, kind: tab.file.kind }
      const scan = (options.scan ?? scanProcedures)(input)
      index.value = buildProcedureIndex(input, scan)
      cache.set(tab.key, index.value)
    }
    syncContext()
    return true
  }

  watch(() => [options.tabs().map(stampOf), options.active()] as const, ([open, tab]) => {
    const live = new Set(open.map(item => item.key))
    for (const key of cache.keys()) if (!live.has(key)) cache.delete(key)
    for (const item of open) {
      const cached = cache.get(item.key)
      if (cached && !sameStamp(cached.stamp, item)) cache.delete(item.key)
    }
    const next = tab && stampOf(tab)
    if (next && current && sameStamp(next, current)) return
    const editing = next && current && next.key === current.key && next.generation === current.generation
    cancel()
    current = next
    index.value = null
    context.value = null
    if (!editing) position = { lineNumber: 1, column: 1 }
    if (!next) return
    if (editing) timer = setTimeout(() => refresh(next), 150)
    else refresh(next)
  }, { immediate: true, flush: 'sync' })

  function cursor(event: ProcedureCursorEvent) {
    if (!current || !sameStamp(event.stamp, current)) return
    position = event.position
    syncContext()
  }

  function navigate({ stamp, targetId }: ProcedureNavigationRequest) {
    const tab = options.active()
    const data = index.value
    if (options.locked() || !tab || !data || !sameStamp(data.stamp, stamp) ||
        !sameStamp(stamp, stampOf(tab))) return false
    const target = targetId === DECLARATIONS_TARGET_ID ? data.declarations :
      data.procedures.find(item => item.id === targetId)?.namePosition
    return !!target && !!options.viewer()?.revealProcedure(stamp, target)
  }

  onScopeDispose(() => {
    cancel()
    current = undefined
    cache.clear()
    index.value = context.value = null
  })

  return { index, context, cursor, navigate, flush: () => !options.locked() && !!current && refresh(current) }
}
