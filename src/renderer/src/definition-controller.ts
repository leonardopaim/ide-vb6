import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { Workspace } from '../../shared/workspace.ts'
import type { SearchSource } from '../../shared/search.ts'
import type { OpenTab, TabSession } from './tab-session.ts'
import type { DefinitionCandidate, DefinitionChoice, DefinitionController, DefinitionListCandidate,
  DefinitionOrigin, DefinitionRequest, DefinitionScope, DefinitionViewer } from './definition-types.ts'
import { sameStamp, stampOf } from './procedure-controller.ts'
import { symbolAt } from './definition-scanner.ts'
import { resolveDefinitions } from './definition-resolver.ts'
import { createDefinitionHistory } from './definition-history.ts'

interface Dependencies {
  session: TabSession
  workspace(): Workspace | undefined
  viewer(): DefinitionViewer | undefined
  locked(): boolean
  inspect(id: string): Promise<SearchSource>
}

interface Query {
  origin: DefinitionOrigin
  request: DefinitionRequest
  matches: readonly DefinitionCandidate[]
}

const stale = 'O conteúdo mudou. Consulte a definição novamente.'

export function createDefinitionController({ session, workspace, viewer, locked, inspect }: Dependencies) {
  const history = createDefinitionHistory()
  const historyVersion = ref(0)
  const busy = ref(false)
  const notice = ref('')
  const partial = ref(false)
  const candidates = shallowRef<readonly DefinitionListCandidate[]>([])
  let serial = 0
  let query: Query | undefined
  let moving = false

  function findOrigin(origin: DefinitionOrigin) {
    return workspace() === origin.catalog && session.tabs.find(tab => sameStamp(stampOf(tab), origin.stamp))
  }

  function previous() {
    return history.peekValid(origin => !!findOrigin(origin))
  }

  const canBack = computed(() => {
    void historyVersion.value
    return !!previous()
  })

  function cancel() {
    serial++
    query = undefined
    candidates.value = []
    busy.value = partial.value = false
    notice.value = ''
  }

  function reset() {
    cancel()
    history.clear()
    historyVersion.value++
  }

  function current(q: Query) {
    return query === q && !locked() && !!session.activeTab && session.activeTab === findOrigin(q.origin)
  }

  function finish(q: Query, message = '') {
    if (q !== query) return
    cancel()
    notice.value = message
  }

  function selectionChanged() {
    if (!moving && (query || notice.value)) cancel()
  }

  watch(workspace, reset, { flush: 'sync' })
  watch(locked, blocked => { if (blocked) cancel() }, { flush: 'sync' })
  watch(() => [session.activeKey, ...session.tabs.map(stampOf)], () => {
    // Um rascunho pode mudar os empates mesmo se não era o destino escolhido.
    if (!moving && (query || notice.value)) cancel()
  }, { flush: 'sync' })
  onScopeDispose(reset)

  async function goToDefinition(scope: DefinitionScope) {
    if (locked() || moving) return
    cancel()
    const catalog = workspace()
    const tab = session.activeTab
    const origin = catalog && viewer()?.captureDefinitionOrigin(catalog)
    if (!catalog || !tab || !origin || findOrigin(origin) !== tab) return
    const symbol = symbolAt(tab.document.text, origin.position, tab.file.kind)
    if (!symbol) {
      notice.value = 'Posicione o cursor sobre um identificador.'
      return
    }
    const request = { id: serial, catalog, scope, symbol, stamp: origin.stamp }
    const q: Query = { request, origin, matches: [] }
    query = q
    busy.value = true
    try {
      const result = await resolveDefinitions(request, {
        tabs: () => session.tabs, inspect, isCurrent: () => current(q),
      })
      if (!current(q) || result.status === 'cancelled') return finish(q)
      const incomplete = result.status === 'partial'
      if (!result.candidates.length) return finish(q, incomplete
        ? 'Busca incompleta. Nenhuma definição encontrada nos arquivos disponíveis.'
        : 'Nenhuma definição encontrada neste escopo.')
      q.matches = result.candidates
      if (!incomplete && q.matches.length === 1) return await jump(q, q.matches[0])
      busy.value = false
      partial.value = incomplete
      candidates.value = q.matches.map(({ destination: _, ...item }) => item)
    } catch {
      finish(q, 'Não foi possível consultar a definição.')
    }
  }

  async function choose(choice: DefinitionChoice) {
    const q = query
    if (!q || choice.requestId !== q.request.id || busy.value || !current(q)) return
    const candidate = q.matches.find(item => item.id === choice.candidateId)
    if (candidate) await jump(q, candidate)
  }

  function matches(tab: OpenTab, item: DefinitionCandidate) {
    if (tab.key !== item.documentKey) return false
    const dest = item.destination
    return dest.kind === 'open' ? sameStamp(stampOf(tab), dest.stamp) : tab.document.text === dest.text
  }

  async function jump(q: Query, item: DefinitionCandidate) {
    if (!current(q)) return finish(q)
    busy.value = true
    candidates.value = []
    let target = session.tabs.find(tab => tab.key === item.documentKey)
    const origin = q.origin
    try {
      if (target) {
        if (!matches(target, item)) return finish(q, stale)
        moving = true
        session.activate(target.key)
      } else {
        const file = q.request.catalog.projects.flatMap(p => p.files).find(f => item.sourceIds.includes(f.id))
        if (!file || item.destination.kind !== 'closed') return finish(q, stale)
        target = await session.openIfCurrent(file, item.documentKey, item.destination.text,
          () => current(q), () => { moving = true })
      }
      if (!target) return finish(q, stale)
      const stamp = stampOf(target)
      await nextTick()
      if (query !== q || locked() || session.activeTab !== target || !findOrigin(origin)) return finish(q)
      const p = item.position
      const line = target.document.text.split('\n', p.lineNumber)[p.lineNumber - 1]
      if (!matches(target, item) || !sameStamp(stamp, stampOf(target)) ||
          line?.slice(p.column - 1, p.column - 1 + item.name.length) !== item.name ||
          !viewer()?.revealDefinition(stamp, p)) {
        await rollback(q, target)
        return finish(q, stale)
      }
      if (target.key !== origin.stamp.key || p.lineNumber !== origin.position.lineNumber ||
          p.column !== origin.position.column) {
        history.push(origin)
        historyVersion.value++
      }
      finish(q)
    } catch {
      if (target) await rollback(q, target)
      finish(q, 'Não foi possível abrir a definição.')
    } finally {
      if (query === q || !query) moving = false
    }
  }

  async function rollback(q: Query, target: OpenTab) {
    if (query !== q || session.activeTab !== target || !findOrigin(q.origin)) return
    session.activate(q.origin.stamp.key)
    await nextTick()
    if (query === q && session.activeTab === findOrigin(q.origin)) viewer()?.restoreDefinitionOrigin(q.origin)
  }

  async function back() {
    if (locked() || moving) return
    cancel()
    const ticket = serial
    const origin = previous()
    if (!origin) {
      notice.value = 'Não há origem disponível para voltar.'
      return
    }
    moving = true
    try {
      if (!session.activate(origin.stamp.key)) return
      await nextTick()
      if (serial !== ticket || locked() || !session.activeTab || session.activeTab !== findOrigin(origin)) return
      if (viewer()?.restoreDefinitionOrigin(origin)) {
        history.confirm(origin)
        historyVersion.value++
      }
    } finally {
      moving = false
    }
  }

  const actions: DefinitionController = { goToDefinition, choose, back, reset, cancel }
  return { ...actions, busy, notice, partial, candidates, canBack, selectionChanged }
}
