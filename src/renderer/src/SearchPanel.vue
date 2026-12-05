<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId, watch } from 'vue'
import type {
  SearchPanelEvents, SearchPanelProps, SearchPreview, SearchQuery, SearchHitTarget, SearchTarget,
} from '../../shared/search.ts'
import {
  allTarget, highlightParts, hitTarget, previewPage, previewStillApplies, resultActions,
  resultPage, resultTotals, searchPageSize,
} from './search-presentation.ts'

const props = defineProps<SearchPanelProps>()
const emit = defineEmits<SearchPanelEvents>()

const term = ref(props.run.query?.term ?? '')
const matchCase = ref(props.run.query?.matchCase ?? false)
const wholeWord = ref(props.run.query?.wholeWord ?? false)
const scope = ref(String(props.run.query?.projectIndex ?? ''))
const replacement = ref('')
const replaceMode = ref(false)
const termInput = ref<HTMLInputElement>()
const replacementInput = ref<HTMLInputElement>()
const results = ref<HTMLElement>()
const previewList = ref<HTMLElement>()
const dialog = ref<HTMLDialogElement>()
const dismissButton = ref<HTMLButtonElement>()
const page = ref(0)
const editPage = ref(0)
const previewDecision = shallowRef<{ preview: SearchPreview; confirmed: boolean }>()
const reasonId = useId()
const previewTitleId = useId()

const query = computed<SearchQuery>(() => ({
  term: term.value,
  matchCase: matchCase.value,
  wholeWord: wholeWord.value,
  projectIndex: scope.value === '' ? null : Number(scope.value),
}))
const running = computed(() => props.run.status === 'running')
const canSearch = computed(() => !props.locked && !running.value && term.value.length > 0 &&
  !/[\r\n]/.test(term.value) &&
  (query.value.projectIndex === null || props.projects[query.value.projectIndex] !== undefined))
const actions = computed(() => resultActions(props.run, query.value, replacement.value, props.locked))
const totals = computed(() => resultTotals(props.run))
const pageCount = computed(() => Math.ceil(totals.value.occurrences / searchPageSize))
const groups = computed(() => resultPage(props.run, page.value).map(({ group, entries }) => ({
  group,
  rows: entries.map((hit) => ({ hit, parts: highlightParts(hit) })),
})))

const failures = computed(() => {
  if (!props.run.failures.length) return []
  const paths = new Map<string, string>()
  for (const project of props.projects) {
    for (const { id, path } of project.files) paths.set(id, path)
  }
  return props.run.failures.map(({ id, message }) => ({ id, path: paths.get(id) ?? id, message }))
})

function counted(value: number, singular: string, plural: string): string {
  return `${value} ${value === 1 ? singular : plural}`
}

function summary(occurrences: number, files: number): string {
  return `${counted(occurrences, 'ocorrência', 'ocorrências')} em ${counted(files, 'arquivo', 'arquivos')}`
}

const status = computed(() => {
  const { status, progress } = props.run
  const count = summary(totals.value.occurrences, totals.value.files)
  const failureCount = failures.value.length ? ` ${counted(failures.value.length, 'falha de leitura', 'falhas de leitura')}.` : ''
  switch (status) {
    case 'idle': return 'Informe um termo para pesquisar.'
    case 'running': return `Pesquisando. ${progress.processed} de ${progress.total} arquivos processados. ${count} até agora.${failureCount}`
    case 'complete': return totals.value.occurrences ? `Pesquisa concluída. ${count}.` : 'Nenhuma ocorrência encontrada.'
    case 'partial': return `Pesquisa incompleta. ${count}.${failureCount}`
    case 'cancelled': return `Pesquisa cancelada. ${progress.processed} de ${progress.total} arquivos processados. ${count}.${failureCount}`
    case 'stale': return `Resultados desatualizados. ${count}. Pesquise novamente.${failureCount}`
  }
})

const displayedPreview = computed(() => {
  const preview = props.preview
  if (previewDecision.value?.preview === preview && !previewDecision.value.confirmed) return null
  return preview
})
const edits = computed(() => displayedPreview.value ? previewPage(displayedPreview.value, editPage.value) : [])
const editPageCount = computed(() => Math.ceil((displayedPreview.value?.occurrenceCount ?? 0) / searchPageSize))
const previewCurrent = computed(() => displayedPreview.value !== null &&
  previewStillApplies(displayedPreview.value, props.run, query.value, replacement.value))
const confirming = computed(() => previewDecision.value?.preview === displayedPreview.value &&
  previewDecision.value.confirmed)

watch(() => props.projects, () => { scope.value = '' })
watch(() => props.run.id, () => {
  page.value = 0
  if (results.value) results.value.scrollTop = 0
})
watch(pageCount, (count) => { page.value = Math.min(page.value, Math.max(0, count - 1)) })
watch(() => props.preview, () => { editPage.value = 0 })
watch([displayedPreview, dialog], ([preview, element], [previous]) => {
  if (!element) return
  if (!preview) {
    if (element.open) element.close()
    return
  }
  if (!element.open) element.showModal()
  if (preview !== previous) {
    if (previewList.value) previewList.value.scrollTop = 0
    dismissButton.value?.focus()
  }
}, { flush: 'post' })

async function focusSearch(replace: boolean, selection?: string): Promise<void> {
  if (confirming.value) return
  dismissPreview()
  replaceMode.value = replace
  if (selection && !/[\r\n]/.test(selection)) term.value = selection
  await nextTick()
  termInput.value?.focus()
  termInput.value?.select()
}

defineExpose({ focusSearch })

async function toggleReplace(): Promise<void> {
  replaceMode.value = !replaceMode.value
  if (replaceMode.value) {
    await nextTick()
    replacementInput.value?.focus()
  }
}

function submit(): void {
  if (canSearch.value) emit('search', query.value)
}

function navigate(target: SearchHitTarget): void {
  if (actions.value.canNavigate) emit('navigate', target)
}

function prepare(target: SearchTarget, matched?: string): void {
  if (!replaceMode.value) return
  const allowed = target.kind === 'all'
    ? actions.value.replaceAllReason === null
    : actions.value.canReplaceOne && matched !== replacement.value
  if (!allowed) return
  emit('prepare-preview', target, replacement.value)
}

function confirmPreview(): void {
  const preview = displayedPreview.value
  if (!preview || confirming.value || props.locked || !previewCurrent.value) return
  previewDecision.value = { preview, confirmed: true }
  emit('confirm-preview', preview)
}

function dismissPreview(): void {
  const preview = displayedPreview.value
  if (!preview || confirming.value) return
  previewDecision.value = { preview, confirmed: false }
  emit('cancel-preview')
}

function changePage(next: number): void {
  if (next < 0 || next >= pageCount.value) return
  page.value = next
  if (results.value) results.value.scrollTop = 0
}

function changeEditPage(next: number): void {
  if (next < 0 || next >= editPageCount.value) return
  editPage.value = next
  if (previewList.value) previewList.value.scrollTop = 0
}
</script>

<template>
  <section class="search-panel" aria-label="Pesquisa no projeto">
    <header class="panel-header">
      <h2>Pesquisar no projeto</h2>
      <button type="button" :aria-expanded="replaceMode" @click="toggleReplace">
        {{ replaceMode ? 'Ocultar substituição' : 'Mostrar substituição' }}
      </button>
      <button type="button" data-testid="search-close" @click="emit('close')">Fechar</button>
    </header>

    <form class="search-form" @submit.prevent="submit">
      <label class="text-field">
        Termo
        <input ref="termInput" v-model="term" type="text" data-testid="search-term" autocomplete="off" spellcheck="false">
      </label>
      <label class="text-field">
        Escopo
        <select v-model="scope" data-testid="search-scope">
          <option value="">Todos os projetos</option>
          <option v-for="(project, index) in projects" :key="index" :value="String(index)">
            {{ project.name }} — {{ project.path }}
          </option>
        </select>
      </label>
      <div class="options">
        <label><input v-model="matchCase" type="checkbox" data-testid="search-case"> Diferenciar maiúsculas</label>
        <label><input v-model="wholeWord" type="checkbox" data-testid="search-word"> Palavra inteira</label>
      </div>
      <div class="controls">
        <button type="submit" data-testid="search-submit" :disabled="!canSearch">Pesquisar</button>
        <button v-if="running" type="button" data-testid="search-cancel" @click="emit('cancel')">Cancelar pesquisa</button>
      </div>
      <div v-if="replaceMode" class="replacement-controls">
        <label class="text-field">
          Reposição
          <input ref="replacementInput" v-model="replacement" type="text" data-testid="search-replacement"
            autocomplete="off" spellcheck="false">
        </label>
        <button type="button" data-testid="search-replace-all" :disabled="actions.replaceAllReason !== null"
          :aria-describedby="actions.replaceAllReason ? reasonId : undefined"
          @click="prepare(allTarget(run))">Substituir todos</button>
        <span v-if="actions.replaceAllReason" :id="reasonId" class="muted">{{ actions.replaceAllReason }}</span>
      </div>
    </form>

    <div class="result-status">
      <p data-testid="search-status" role="status" aria-live="polite" aria-atomic="true">{{ status }}</p>
      <p v-if="run.query" class="muted">Termo pesquisado «<code>{{ run.query.term }}</code>»</p>
    </div>

    <div v-if="groups.length || failures.length" ref="results" class="result-list" tabindex="0"
      role="region" aria-label="Ocorrências e falhas de leitura">
      <details v-if="failures.length" class="read-failures">
        <summary>{{ counted(failures.length, 'arquivo ignorado', 'arquivos ignorados') }}</summary>
        <ul>
          <li v-for="failure in failures" :key="failure.id">
            <span class="path">{{ failure.path }}</span> — {{ failure.message }}
          </li>
        </ul>
      </details>
      <section v-for="{ group, rows } in groups" :key="group.documentKey" class="result-group">
        <h3 class="path" :title="group.path">{{ group.path }}</h3>
        <ul class="entries">
          <li v-for="{ hit, parts } in rows" :key="hit.start" class="result-row">
            <button type="button" class="hit" data-testid="search-hit" :disabled="!actions.canNavigate"
              @click="navigate(hitTarget(run, group, hit))">
              <span class="muted">Linha {{ hit.line }}, coluna {{ hit.column }}</span>
              <code>{{ parts.before }}<mark>{{ parts.match }}</mark>{{ parts.after }}</code>
            </button>
            <button v-if="replaceMode" type="button" data-testid="search-replace-one"
              :aria-label="`Substituir ocorrência na linha ${hit.line}, coluna ${hit.column} de ${group.path}`"
              :disabled="!actions.canReplaceOne || hit.matched === replacement"
              @click="prepare(hitTarget(run, group, hit), hit.matched)">
              Substituir ocorrência
            </button>
          </li>
        </ul>
      </section>
    </div>

    <nav v-if="pageCount > 1" class="pagination" aria-label="Páginas de resultados">
      <button type="button" :aria-disabled="page === 0" @click="changePage(page - 1)">Anterior</button>
      <span role="status">Página {{ page + 1 }} de {{ pageCount }}</span>
      <button type="button" data-testid="search-next-page" :aria-disabled="page + 1 >= pageCount"
        @click="changePage(page + 1)">Próxima</button>
    </nav>

    <dialog ref="dialog" class="search-dialog" :aria-labelledby="previewTitleId"
      @cancel.prevent="dismissPreview" @keydown.esc.stop.prevent="dismissPreview">
      <template v-if="displayedPreview">
        <h2 :id="previewTitleId">Prévia da substituição</h2>
        <p>{{ summary(displayedPreview.occurrenceCount, displayedPreview.fileCount) }}.</p>
        <p>Termo «<code>{{ displayedPreview.query.term }}</code>»</p>
        <p v-if="displayedPreview.replacement === ''">Excluir o trecho encontrado.</p>
        <p v-else>Reposição «<code>{{ displayedPreview.replacement }}</code>»</p>
        <p>As alterações ficam nas abas até você salvar.</p>
        <div ref="previewList" class="preview-list" role="region" aria-label="Antes e depois" tabindex="0">
          <section v-for="{ group, entries } in edits" :key="group.documentKey" class="result-group">
            <h3 class="path">{{ group.path }}</h3>
            <ul class="entries">
              <li v-for="entry in entries" :key="entry.start" class="edit-row">
                <span class="muted">Antes</span><code>{{ entry.before }}</code>
                <span class="muted">Depois</span><code>{{ entry.after || '(linha vazia)' }}</code>
              </li>
            </ul>
          </section>
        </div>
        <nav v-if="editPageCount > 1" class="pagination" aria-label="Páginas da prévia">
          <button type="button" :aria-disabled="editPage === 0" @click="changeEditPage(editPage - 1)">Anterior</button>
          <span role="status">Página {{ editPage + 1 }} de {{ editPageCount }}</span>
          <button type="button" :aria-disabled="editPage + 1 >= editPageCount"
            @click="changeEditPage(editPage + 1)">Próxima</button>
        </nav>
        <p v-if="!previewCurrent && !confirming" role="status">A prévia está desatualizada. Cancele e revise os resultados.</p>
        <div class="dialog-actions">
          <button ref="dismissButton" type="button" data-testid="search-dismiss" autofocus :disabled="confirming"
            @click="dismissPreview">Cancelar</button>
          <button type="button" data-testid="search-confirm" :disabled="!previewCurrent || locked || confirming"
            @click="confirmPreview">Confirmar</button>
        </div>
      </template>
    </dialog>
  </section>
</template>

<style scoped>
.search-panel {
  align-self: stretch;
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  max-height: 40vh;
  min-height: 0;
  overflow: auto;
  border-top: 1px solid var(--border);
  background: var(--panel);
}

.panel-header, .search-form, .options, .controls, .replacement-controls, .pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.7rem;
}

.panel-header, .search-form, .result-status, .pagination {
  flex: 0 0 auto;
  padding: 0.4rem 0.8rem;
}

.panel-header h2 {
  flex: 1 1 auto;
  margin: 0;
  font-size: 1rem;
}

.search-form { align-items: end; }
.options, .controls { min-height: 2rem; }
.options label { display: inline-flex; align-items: center; gap: 0.2rem; }
.replacement-controls { flex: 1 1 100%; align-items: end; }
.replacement-controls .muted { align-self: center; }

.text-field {
  display: grid;
  flex: 1 1 11rem;
  gap: 0.2rem;
  min-width: min(100%, 10rem);
  max-width: 27rem;
  color: var(--muted);
  font-size: 0.86rem;
}

.text-field input, .text-field select, button {
  min-height: 2rem;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: inherit;
  font: inherit;
}

.text-field input, .text-field select { width: 100%; padding: 0.2rem 0.4rem; background: #151719; color: #e9ecee; }
.options input { accent-color: var(--accent); }
button { padding: 0.25rem 0.55rem; background: #ffffff0a; cursor: pointer; }
button:not(:disabled):not([aria-disabled="true"]):hover { background: #ffffff19; }
button:disabled, button[aria-disabled="true"] { opacity: 0.62; cursor: default; }
button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible,
[tabindex]:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

.result-status {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.9rem;
  border-top: 1px solid var(--border);
}

p, h3 { margin: 0; }
.muted { color: var(--muted); }
.path { overflow-wrap: anywhere; }
code { font-family: Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
mark { background: #f3d37d; color: #1b1810; }
.result-list, .preview-list { overflow: auto; }
.result-list { flex: 1 1 auto; min-height: min(5rem, 18vh); }
.result-group h3 { padding: 0.35rem 0.8rem; background: #ffffff09; font-size: 0.9rem; }
.entries { margin: 0; padding: 0; list-style: none; }
.read-failures { padding: 0.3rem 0.8rem; color: #ffb3ab; }

.result-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  padding: 0.18rem 0.8rem;
}

.hit {
  display: flex;
  flex: 1 1 24rem;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15rem 0.75rem;
  min-width: 0;
  border-color: transparent;
  background: transparent;
  text-align: left;
}

.hit .muted { font-size: 0.86rem; }
.hit code { min-width: 0; }
.pagination { justify-content: flex-end; border-top: 1px solid var(--border); }

.search-dialog {
  box-sizing: border-box;
  width: min(48rem, calc(100vw - 2rem));
  max-height: calc(100vh - 2rem);
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel);
  color: inherit;
}

.search-dialog::backdrop { background: #0009; }
.search-dialog h2 { margin: 0 0 0.5rem; font-size: 1.2rem; }
.search-dialog p { margin: 0.35rem 0; }
.preview-list { max-height: 40vh; margin-top: 0.6rem; border: 1px solid var(--border); }
.edit-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.15rem 0.75rem;
  padding: 0.45rem 0.8rem;
  border-top: 1px solid var(--border);
}
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.65rem; }
</style>
