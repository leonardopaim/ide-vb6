interface EditorTab {
  readonly key: string
  readonly generation: number
  readonly document: { readonly text: string }
}

interface Disposable {
  dispose(): void
}

interface TextModel<Event> extends Disposable {
  getValue(): string
  getAlternativeVersionId(): number
  onDidChangeContent(listener: (event: Event) => void): Disposable
}

interface EditorAdapter<Model, ViewState> {
  createModel(text: string): Model
  setModel(model: Model | null): void
  saveViewState(): ViewState | null
  restoreViewState(state: ViewState): void
}

interface Entry<Model, ViewState> {
  key: string
  generation: number
  model: Model
  viewState: ViewState | null
  subscription: Disposable
}

export function createEditorModels<Model extends TextModel<Event>, ViewState, Event>(
  adapter: EditorAdapter<Model, ViewState>,
  onChange: (key: string, generation: number, text: string, event: Event, previousVersion: number, version: number) => void,
) {
  const entries = new Map<string, Entry<Model, ViewState>>()
  let active: Entry<Model, ViewState> | undefined

  function sync(tabs: readonly EditorTab[], activeKey: string | undefined): void {
    const generations = new Map(tabs.map((tab) => [tab.key, tab.generation]))
    const removed: Array<Entry<Model, ViewState>> = []
    for (const [key, entry] of entries) {
      if (generations.get(key) === entry.generation) continue
      entries.delete(key)
      removed.push(entry)
    }

    if (active && (active.key !== activeKey || !entries.has(active.key))) {
      if (entries.has(active.key)) active.viewState = adapter.saveViewState()
      adapter.setModel(null)
      active = undefined
    }

    for (const entry of removed) {
      entry.subscription.dispose()
      entry.model.dispose()
    }

    for (const { key, generation, document } of tabs) {
      if (entries.has(key)) continue
      const model = adapter.createModel(document.text)
      let previousVersion = model.getAlternativeVersionId()
      const subscription = model.onDidChangeContent((event) => {
        if (entries.get(key)?.model !== model) return
        const version = model.getAlternativeVersionId()
        const previous = previousVersion
        previousVersion = version
        onChange(key, generation, model.getValue(), event, previous, version)
      })
      entries.set(key, { key, generation, model, subscription, viewState: null })
    }

    const next = activeKey === undefined ? undefined : entries.get(activeKey)
    if (!next || next === active) return
    adapter.setModel(next.model)
    if (next.viewState !== null) adapter.restoreViewState(next.viewState)
    active = next
  }

  function lookup(key: string, generation: number): Model | undefined {
    const entry = entries.get(key)
    return entry?.generation === generation ? entry.model : undefined
  }

  return { sync, lookup, dispose: () => sync([], undefined) }
}
