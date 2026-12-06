import { shallowReactive, shallowRef } from 'vue'
import type { EditingWorkspaceApi, Interpretation, SourceDocument, SourceFile } from '../../shared/workspace.ts'
import { DocumentState } from './document-state.ts'

export interface OpenTab {
  readonly key: string
  readonly file: SourceFile
  readonly ids: readonly string[]
  readonly generation: number
  readonly document: DocumentState
}

export interface TabSession {
  readonly tabs: readonly OpenTab[]
  readonly activeKey: string | undefined
  readonly activeTab: OpenTab | undefined
  /** Read errors reject. A request from a cleared catalog resolves to undefined. */
  openIfCurrent(file: SourceFile, key: string, text: string, current: () => boolean, beforeActivate?: () => void): Promise<OpenTab | undefined>
  open(file: SourceFile): Promise<OpenTab | undefined>
  activate(key: string): boolean
  close(tab: OpenTab): boolean
  /** Reread after draft confirmation. Resolve to undefined if the tab is no longer open. */
  reopen(tab: OpenTab, interpretation?: Interpretation): Promise<OpenTab | undefined>
  clear(): void
}

interface TabModel {
  generation: number
  document: DocumentState
}

interface SessionTab extends OpenTab {
  ids: readonly string[]
  model: TabModel
}

interface PendingOpen {
  selection: number
  result: Promise<OpenTab | undefined>
}

interface Catalog {
  tabsById: Map<string, SessionTab>
  pending: Map<string, PendingOpen>
  tail: Promise<void>
}

interface SessionView {
  tabs: readonly SessionTab[]
  activeKey: string | undefined
}

function createCatalog(): Catalog {
  return { tabsById: new Map(), pending: new Map(), tail: Promise.resolve() }
}

export function createTabSession(readSource: EditingWorkspaceApi['readSource']): TabSession {
  const view = shallowRef<SessionView>({ tabs: [], activeKey: undefined })
  let catalog = createCatalog()
  let generation = 0
  let selection = 0
  let lastSelected = 0

  function createModel(id: string, source: SourceDocument): TabModel {
    // DocumentState compares save attempts and separator arrays by reference.
    return { generation: ++generation, document: shallowReactive(new DocumentState(id, source)) }
  }

  function select(tab: OpenTab, order: number, tabs = view.value.tabs): void {
    const previous = view.value
    let activeKey = previous.activeKey
    if (order > lastSelected || activeKey === undefined) {
      lastSelected = Math.max(order, lastSelected)
      activeKey = tab.key
    }
    if (tabs !== previous.tabs || activeKey !== previous.activeKey) {
      view.value = { tabs, activeKey }
    }
  }

  function enqueueRead(
    current: Catalog,
    id: string,
    accept: (source: SourceDocument) => OpenTab | undefined,
    interpretation?: Interpretation,
    stillRelevant = () => true,
  ): Promise<OpenTab | undefined> {
    const isCurrent = () => current === catalog && stillRelevant()
    // Preserve open order and prevent overlapping reads from issuing revisions for the same ID.
    const result = current.tail.then(async () => {
      if (!isCurrent()) return
      try {
        const source = await readSource(id, interpretation)
        if (isCurrent()) return accept(source)
      } catch (error) {
        if (isCurrent()) throw error
      }
    })
    // Later reads must still run after a failure. A new catalog gets its own queue.
    current.tail = result.then(() => undefined, () => undefined)
    return result
  }

  function register(current: Catalog, file: SourceFile, source: SourceDocument, order: number) {
    const tab: SessionTab = shallowReactive({
      key: source.documentKey,
      file,
      ids: [file.id],
      model: createModel(file.id, source),
      get generation() { return this.model.generation },
      get document() { return this.model.document },
    })
    current.tabsById.set(file.id, tab)
    select(tab, order, [...view.value.tabs, tab])
    return tab
  }

  // A inspeção de F12 não autoriza trocar de aba se a origem ou o destino mudou.
  function openIfCurrent(file: SourceFile, key: string, text: string, current: () => boolean, beforeActivate?: () => void) {
    const owner = catalog
    const order = selection
    const valid = () => order === selection && !owner.tabsById.has(file.id) &&
      !owner.pending.has(file.id) && !view.value.tabs.some(tab => tab.key === key) && current()
    return enqueueRead(owner, file.id, source => {
      if (source.documentKey !== key || source.text.replace(/\r\n?/g, '\n') !== text) return
      beforeActivate?.()
      return register(owner, file, source, ++selection)
    }, undefined, valid)
  }

  function open(file: SourceFile): Promise<OpenTab | undefined> {
    const current = catalog
    const order = ++selection
    const known = current.tabsById.get(file.id)
    if (known) {
      select(known, order)
      return Promise.resolve(known)
    }

    const pending = current.pending.get(file.id)
    if (pending) {
      pending.selection = order
      return pending.result
    }

    const request: PendingOpen = {
      selection: order,
      result: enqueueRead(current, file.id, (source) => {
        const existing = view.value.tabs.find((tab) => tab.key === source.documentKey)
        if (existing) {
          current.tabsById.set(file.id, existing)
          existing.ids = [...existing.ids, file.id]
          select(existing, request.selection)
          return existing
        }

        return register(current, file, source, request.selection)
      }).finally(() => current.pending.delete(file.id)),
    }
    current.pending.set(file.id, request)
    return request.result
  }

  function activate(key: string): boolean {
    const tab = view.value.tabs.find((candidate) => candidate.key === key)
    if (!tab) return false
    select(tab, ++selection)
    return true
  }

  function close(tab: OpenTab): boolean {
    const { tabs, activeKey } = view.value
    const index = tabs.findIndex((candidate) => candidate === tab)
    if (index === -1) return false
    for (const id of tab.ids) catalog.tabsById.delete(id)
    view.value = {
      tabs: tabs.filter((candidate) => candidate !== tab),
      activeKey: activeKey === tab.key ? (tabs[index + 1] ?? tabs[index - 1])?.key : activeKey,
    }
    return true
  }

  function reopen(tab: OpenTab, interpretation?: Interpretation): Promise<OpenTab | undefined> {
    const current = catalog
    const id = tab.file.id
    const target = current.tabsById.get(id)
    if (target !== tab) return Promise.resolve(undefined)

    return enqueueRead(current, id, (source) => {
      if (source.documentKey !== target.key) {
        throw new Error('O destino do fonte mudou desde a abertura.')
      }
      target.model = createModel(id, source)
      return target
    }, interpretation, () => current.tabsById.get(id) === target)
  }

  function clear(): void {
    catalog.tabsById.clear()
    catalog.pending.clear()
    catalog = createCatalog()
    view.value = { tabs: [], activeKey: undefined }
  }

  return {
    get tabs() { return view.value.tabs },
    get activeKey() { return view.value.activeKey },
    get activeTab() { return view.value.tabs.find((tab) => tab.key === view.value.activeKey) },
    open,
    openIfCurrent,
    activate,
    close,
    reopen,
    clear,
  }
}
