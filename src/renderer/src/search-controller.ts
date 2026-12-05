import { nextTick, ref, shallowRef } from 'vue'
import type { Workspace } from '../../shared/workspace.ts'
import type {
  SearchGroup, SearchHitTarget, SearchPreview, SearchQuery, SearchRun, SearchSource, SearchTarget, SearchViewerApi,
} from '../../shared/search.ts'
import { findMatches, normalizeSearchText, planEdits, validateSearchQuery } from './search-engine.ts'
import type { OpenTab, TabSession } from './tab-session.ts'

interface Dependencies {
  session: TabSession
  workspace(): Workspace | undefined
  inspect(id: string): Promise<SearchSource>
  viewer(): (SearchViewerApi & { matches(key: string, generation: number, text: string): boolean }) | undefined
  notice(message: string): void
}

const staleMessage = 'O conteúdo mudou. Pesquise novamente antes de continuar.'

function emptyRun(id: number): SearchRun {
  return { id, query: null, groups: [], failures: [], progress: { processed: 0, total: 0 }, status: 'idle' }
}

function current(group: SearchGroup, tab: OpenTab | undefined): boolean {
  if (!tab) return group.generation === null
  return tab.key === group.documentKey && tab.document.text === group.text &&
    (group.generation === null ||
      (group.generation === tab.generation && group.editVersion === tab.document.editVersion))
}

export function createSearchController({ session, workspace, inspect, viewer, notice }: Dependencies) {
  const run = shallowRef<SearchRun>(emptyRun(0))
  const preview = shallowRef<SearchPreview | null>(null)
  const applying = ref(false)
  const navigating = ref(false)
  let navigation = 0
  const byKey = (key: string) => session.tabs.find(tab => tab.key === key)
  const dismiss = () => { preview.value = null }

  function reset() {
    navigation++
    navigating.value = false
    dismiss()
    run.value = emptyRun(run.value.id + 1)
  }

  function cancel() {
    if (run.value.status === 'running') run.value = { ...run.value, status: 'cancelled' }
  }

  function stale() {
    dismiss()
    run.value = { ...run.value, status: 'stale' }
    notice(staleMessage)
  }

  function invalidateChanged() {
    if (applying.value || run.value.status === 'stale') return
    for (const group of run.value.groups) {
      const tab = byKey(group.documentKey)
      if (!current(group, tab)) return stale()
      if (tab && group.generation === null) {
        group.generation = tab.generation
        group.editVersion = tab.document.editVersion
      }
    }
  }

  async function start(query: SearchQuery) {
    const catalog = workspace()
    if (!catalog || applying.value) return
    reset()
    notice('')
    try { validateSearchQuery(query, catalog.projects.length) }
    catch (error) { notice((error as Error).message); return }
    const projects = query.projectIndex === null ? catalog.projects : [catalog.projects[query.projectIndex]]
    const files = projects.flatMap(project => project.files)
    const id = run.value.id
    const seen = new Set<string>()
    const active = () => run.value.id === id && run.value.status === 'running' && catalog === workspace()
    const failures = catalog.issues.map(issue => ({ id: issue.path, message: issue.message }))
    run.value = { ...emptyRun(id), query: { ...query }, status: 'running', failures,
      progress: { processed: 0, total: files.length } }
    for (const [index, file] of files.entries()) {
      if (index) await new Promise(resolve => setTimeout(resolve, 0))
      if (!active()) return
      const state = run.value
      try {
        const known = session.tabs.find(tab => tab.ids.includes(file.id))
        const source = known ? { documentKey: known.key, text: known.document.text } : await inspect(file.id)
        if (!active()) return
        const { documentKey } = source
        if (!seen.has(documentKey)) {
          seen.add(documentKey)
          const tab = byKey(documentKey)
          const text = tab?.document.text ?? normalizeSearchText(source.text)
          const hits = findMatches(text, query)
          if (hits.length) state.groups.push({
            id: file.id, path: file.path, documentKey, text, hits,
            generation: tab?.generation ?? null, editVersion: tab?.document.editVersion ?? null,
          })
        }
      } catch {
        if (!active()) return
        state.failures.push({ id: file.id, message: 'Não foi possível ler este fonte.' })
      }
      run.value = { ...state, progress: { processed: index + 1, total: files.length } }
    }
    if (active()) run.value = { ...run.value, status: failures.length ? 'partial' : 'complete' }
  }

  function usable(target: SearchTarget) {
    const { id, status } = run.value
    return target.runId === id && !applying.value && (status === 'complete' ||
      (target.kind === 'hit' && (status === 'partial' || status === 'cancelled')))
  }

  async function open(group: SearchGroup) {
    const tab = byKey(group.documentKey)
    if (tab) {
      if (!current(group, tab)) throw Error(staleMessage)
      session.activate(tab.key)
      return tab
    }
    const file = workspace()?.projects.flatMap(p => p.files).find(f => f.id === group.id)
    if (!file || group.generation !== null) throw Error(staleMessage)
    return session.open(file)
  }

  async function navigate(target: SearchHitTarget) {
    if (!usable(target) || preview.value) return
    const group = run.value.groups.find(g => g.documentKey === target.documentKey)
    const hit = group?.hits.find(h => h.start === target.start)
    if (!group || !hit) return
    const ticket = ++navigation
    navigating.value = true
    try {
      const tab = await open(group)
      await nextTick()
      if (ticket !== navigation || !usable(target)) return
      if (!tab || !current(group, tab)) return stale()
      if (session.activeTab !== tab) return
      group.generation = tab.generation
      group.editVersion = tab.document.editVersion
      if (!viewer()?.revealSearchHit(tab.key, tab.generation, hit)) stale()
    } catch {
      if (ticket === navigation) stale()
    } finally {
      if (ticket === navigation) navigating.value = false
    }
  }

  function prepare(target: SearchTarget, replacement: string) {
    dismiss()
    const { groups, query } = run.value
    if (!query || !usable(target) || navigating.value) return
    const files = []
    let occurrenceCount = 0
    for (const group of groups) {
      if (target.kind === 'hit' && group.documentKey !== target.documentKey) continue
      if (!current(group, byKey(group.documentKey))) return stale()
      const hits = target.kind === 'all' ? group.hits : group.hits.filter(h => h.start === target.start)
      const plan = planEdits(group.text, hits, replacement)
      if (!plan.edits.length) continue
      files.push({ documentKey: group.documentKey, path: group.path, before: group.text, ...plan })
      occurrenceCount += plan.edits.length
    }
    if (files.length) preview.value = { target: { ...target }, query: { ...query }, replacement,
      files, occurrenceCount, fileCount: files.length }
  }

  async function confirm(plan: SearchPreview) {
    if (!plan || plan !== preview.value || !usable(plan.target) || navigating.value) return
    const original = session.activeKey
    const existing = new Set(session.tabs)
    const opened: OpenTab[] = []
    const applied: string[] = []
    const catalog = workspace()
    const state = run.value
    applying.value = true
    try {
      const ready = []
      for (const file of plan.files) {
        const group = state.groups.find(g => g.documentKey === file.documentKey)!
        const tab = await open(group)
        if (tab && !existing.has(tab)) opened.push(tab)
        if (!tab || !current(group, tab) || workspace() !== catalog || run.value !== state) throw Error(staleMessage)
        ready.push({ file, group, tab })
      }
      await nextTick()
      const editor = viewer()
      // Preflight the entire batch, then edit synchronously, with no IPC or awaits between models.
      if (!editor || preview.value !== plan || state !== run.value || workspace() !== catalog ||
        ready.some(({ group, tab }) => byKey(group.documentKey) !== tab || !current(group, tab) ||
          !editor.matches(tab.key, tab.generation, group.text))) throw Error(staleMessage)
      for (const { tab, file } of ready) {
        if (!editor.applySearchEdits(tab.key, tab.generation, file.edits)) throw Error(staleMessage)
        applied.push(file.path)
      }
      run.value = { ...state, status: 'stale' }
      notice('Substituições aplicadas nas abas. Revise as alterações antes de salvar.')
    } catch {
      if (catalog !== workspace() || state !== run.value) return
      for (const tab of opened) if (!tab.document.dirty) session.close(tab)
      stale()
      if (applied.length) {
        const remaining = plan.files.slice(applied.length).map(file => file.path)
        notice('Substituição interrompida. Alterados: ' + applied.join(', ') + '. Pendentes: ' + remaining.join(', '))
      }
    } finally {
      if (original && workspace() === catalog) session.activate(original)
      dismiss()
      applying.value = false
    }
  }

  return { run, preview, applying, navigating, start, cancel, reset, navigate, prepare, confirm, dismiss, invalidateChanged }
}
