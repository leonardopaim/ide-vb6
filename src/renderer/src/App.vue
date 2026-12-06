<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, shallowRef, watch } from 'vue'
import type { editor } from 'monaco-editor/editor/editor.api.js'
import type { Interpretation, SourceEol, SourceFile, Workspace } from '../../shared/workspace.ts'
import CodeViewer from './CodeViewer.vue'
import DefinitionPicker from './DefinitionPicker.vue'
import { createDefinitionController } from './definition-controller.ts'
import type { DefinitionScope } from './definition-types.ts'
import { buildTarget } from '../../shared/build-target.ts'
import type { DraftChoice } from './document-state.ts'
import ProcedureBar from './ProcedureBar.vue'
import { createProcedureController } from './procedure-controller.ts'
import { saveTabs } from './save-tabs.ts'
import SearchPanel from './SearchPanel.vue'
import { createSearchController } from './search-controller.ts'
import TabBar from './TabBar.vue'
import { createTabSession, type OpenTab } from './tab-session.ts'
import { prepareDeparture } from './tab-transitions.ts'

interface DepartureChoice {
  mode: 'draft' | 'conflict'
  tabs: readonly OpenTab[]
}

const eolLabels: Record<SourceEol, string> = {
  CRLF: 'CRLF', LF: 'LF', CR: 'CR', mixed: 'Quebras mistas', none: 'Sem quebras',
}

const workspace = shallowRef<Workspace>()
const compiler = ref<string | null>(null)
const building = ref(false)
const buildMessage = ref('')
const target = computed(() => workspace.value && buildTarget(workspace.value))
const session = createTabSession((id, interpretation) => window.workspace.readSource(id, interpretation))
const transitioning = ref(false)
const closing = ref(false)
const saving = ref(false)
const opening = ref(false)
const pendingReads = ref(0)
const loading = computed(() => pendingReads.value > 0)
let lastSelection = 0
const openingError = ref('')
const sourceError = ref('')
const reopenErrors = shallowReactive(new Map<OpenTab, string>())
const transitionNotice = ref('')
const viewer = ref<InstanceType<typeof CodeViewer>>()
const procedureBar = ref<InstanceType<typeof ProcedureBar>>()
const searchPanel = ref<InstanceType<typeof SearchPanel>>()
const searchButton = ref<HTMLButtonElement>()
const searchVisible = ref(false)
const searchCatalog = ref(0)
const search = createSearchController({
  session,
  workspace: () => workspace.value,
  inspect: id => window.workspace.inspectSource(id),
  viewer: () => viewer.value,
  notice: message => { transitionNotice.value = message },
})
const { run: searchRun, preview: searchPreview } = search
const savedCount = ref<number>()
const choiceDialog = ref<HTMLDialogElement>()
const cancelButton = ref<HTMLButtonElement>()
const emptyArea = ref<HTMLDivElement>()
const choice = shallowRef<DepartureChoice>()
let decide: ((choice: DraftChoice) => void) | undefined
let mounted = false
let removeCloseListener: (() => void) | undefined
const closeTokens = new Set<string>()

const tabs = computed(() => session.tabs)
const active = computed(() => session.activeTab)
const draft = computed(() => active.value?.document)
const activeSourceError = computed(() => sourceError.value || (active.value && reopenErrors.get(active.value)))
const projectCount = computed(() => workspace.value?.projects.length ?? 0)
const fileCount = computed(() => workspace.value?.projects.reduce((count, project) => count + project.files.length, 0) ?? 0)
const hasIssues = computed(() => Boolean(workspace.value?.issues.length))
const locked = computed(() => building.value || transitioning.value || closing.value || search.applying.value)
const tabSelectionBlocked = computed(() => locked.value || search.navigating.value || searchPreview.value !== null)
const saveBlocked = computed(() => tabSelectionBlocked.value || saving.value)
const transitionBlocked = computed(() => saveBlocked.value || loading.value)
const searchLocked = computed(() => locked.value || saving.value || loading.value)
const searchCommandBlocked = computed(() => !workspace.value || searchLocked.value || searchPreview.value !== null)
const pendingCount = computed(() => tabs.value.filter(tab => tab.document.dirty).length)
const saveDetails = computed(() => tabs.value.filter(tab => tab.document.dirty || tab.document.failure))
const collectiveChoice = computed(() => choice.value?.mode === 'draft' && choice.value.tabs.length > 1)
const alternateEncoding = computed<Interpretation | undefined>(() => {
  const state = draft.value
  if (!state || state.bom) return undefined
  return state.encoding === 'UTF-8' ? 'Windows-1252' : 'UTF-8'
})

const procedures = createProcedureController({
  tabs: () => tabs.value,
  active: () => active.value,
  viewer: () => viewer.value,
  locked: () => tabSelectionBlocked.value || loading.value,
})

const definitionScope = shallowRef<DefinitionScope>({ kind: 'active' })
const grouped = computed(() => /\.vbg$/i.test(workspace.value?.path ?? ''))
const definitions = createDefinitionController({
  session,
  workspace: () => workspace.value,
  viewer: () => viewer.value,
  inspect: id => window.workspace.inspectSource(id),
  locked: () => transitionBlocked.value,
})
function changeScope(scope: DefinitionScope) {
  definitions.cancel()
  definitionScope.value = scope
}

watch(workspace, () => changeScope({ kind: 'active' }))
watch(() => tabs.value.map(tab => [tab.key, tab.generation, tab.document.editVersion]), search.invalidateChanged)

function formatError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') ||
    'Falha inesperada ao acessar o arquivo.'
}

async function askChoice(tabs: readonly OpenTab[], mode: DepartureChoice['mode'] = 'draft'): Promise<DraftChoice> {
  choice.value = { tabs, mode }
  await nextTick()
  const dialog = choiceDialog.value
  if (!mounted || !dialog || dialog.open) return 'cancel'
  dialog.showModal()
  cancelButton.value?.focus()
  return new Promise((resolve) => {
    decide = resolve
  })
}

function resolveChoice(answer: DraftChoice): void {
  const resolve = decide
  if (!resolve) return
  decide = undefined
  choiceDialog.value?.close()
  choice.value = undefined
  resolve(answer)
}

function onDialogClosed(): void {
  if (!choiceDialog.value?.open) resolveChoice('cancel')
}

async function saveSelection(selection: readonly OpenTab[]): Promise<void> {
  if (saving.value) return
  saving.value = true
  try {
    const versions = selection.map(tab => tab.document.editVersion)
    const results = await saveTabs(selection, request => window.workspace.saveSource(request))
    if (!mounted) return
    savedCount.value = results.filter(result => result.status !== 'failed').length
    if (selection.some((tab, index) => tab.document.editVersion !== versions[index])) {
      transitionNotice.value = 'O código foi alterado durante o salvamento. Confira as alterações no editor.'
    }
  } finally {
    saving.value = false
  }
}

async function saveFromToolbar(selection: readonly OpenTab[]): Promise<void> {
  if (saveBlocked.value || !selection.some(tab => tab.document.dirty)) return
  transitionNotice.value = ''
  try {
    await saveSelection(selection)
  } catch (error) {
    transitionNotice.value = formatError(error)
  }
}

function saveActive(): void {
  if (active.value) void saveFromToolbar([active.value])
}

function saveAll(): void {
  void saveFromToolbar(tabs.value)
}

async function runTransition(
  selection: readonly OpenTab[],
  action: () => void | Promise<void>,
  mode: DepartureChoice['mode'] = 'draft',
): Promise<void> {
  if (!mounted || transitionBlocked.value) return
  transitioning.value = true
  transitionNotice.value = ''
  try {
    await nextTick()
    if (!mounted) return
    if (mode === 'conflict' && await askChoice(selection, 'conflict') !== 'discard') return
    const allowed = await prepareDeparture(selection,
      dirty => mode === 'conflict' ? Promise.resolve('discard') : askChoice(dirty),
      saveSelection)
    if (allowed && mounted) await action()
  } catch (error) {
    transitionNotice.value = formatError(error)
  } finally {
    transitioning.value = false
  }
}

function openWorkspace(): Promise<void> {
  return runTransition(tabs.value, async () => {
    opening.value = true
    openingError.value = ''
    try {
      const result = await window.workspace.openWorkspace()
      if (!result || !mounted) return
      search.reset()
      session.clear()
      workspace.value = result
      buildMessage.value = ''
      searchCatalog.value++
      sourceError.value = ''
      reopenErrors.clear()
      savedCount.value = undefined
    } catch (error) {
      openingError.value = formatError(error)
    } finally {
      opening.value = false
    }
  })
}

async function selectSource(file: SourceFile): Promise<void> {
  if (tabSelectionBlocked.value) return
  const selection = ++lastSelection
  sourceError.value = ''
  pendingReads.value++
  try {
    await session.open(file)
  } catch (error) {
    if (selection === lastSelection) sourceError.value = file.path + ' · ' + formatError(error)
  } finally {
    pendingReads.value--
  }
}

function activateTab(key: string): void {
  if (tabSelectionBlocked.value) return
  if (session.activate(key)) {
    lastSelection++
    sourceError.value = ''
  }
}

async function closeTab(key: string): Promise<void> {
  const tab = tabs.value.find(candidate => candidate.key === key)
  if (!tab) return
  await runTransition([tab], () => {
    session.close(tab)
    reopenErrors.delete(tab)
  })
  if (tabs.value.length) return
  await nextTick()
  if (document.activeElement === document.body) emptyArea.value?.focus()
}

function reopenSource(mode: DepartureChoice['mode'], interpretation?: Interpretation): void {
  const tab = active.value
  if (!tab) return
  void runTransition([tab], async () => {
    sourceError.value = ''
    reopenErrors.delete(tab)
    try {
      await session.reopen(tab, interpretation)
    } catch (error) {
      reopenErrors.set(tab, formatError(error))
    }
  }, mode)
}

function onEdit(key: string, generation: number, text: string, event: editor.IModelContentChangedEvent,
  previousVersion: number, version: number): void {
  const tab = tabs.value.find(candidate => candidate.key === key && candidate.generation === generation)
  tab?.document.applyChanges(text, event.changes, previousVersion, version, event.isUndoing || event.isRedoing)
}

async function onCloseRequested(token: string): Promise<void> {
  if (closeTokens.has(token)) return
  closeTokens.add(token)
  let allow = false
  await runTransition(tabs.value, () => {
    closing.value = true
    allow = true
  })
  try {
    await window.workspace.resolveClose(token, allow)
  } catch (error) {
    if (allow) closing.value = false
    transitionNotice.value = formatError(error)
  }
}

async function showSearch(replace: boolean): Promise<void> {
  if (searchCommandBlocked.value) return
  const selection = viewer.value?.selectedText()
  searchVisible.value = true
  await nextTick()
  if (searchCommandBlocked.value) return
  await searchPanel.value?.focusSearch(replace, selection && !/[\r\n]/.test(selection) ? selection : undefined)
}

function hideSearch(): void {
  if (searchPreview.value !== null || search.applying.value) return
  searchVisible.value = false
  searchButton.value?.focus()
}

function procedureShortcutBlocked(target: EventTarget | null): boolean {
  return tabSelectionBlocked.value || loading.value || !!document.querySelector('dialog[open]') ||
    (target instanceof Element && !!target.closest('select, .search-panel input, .code-viewer .find-widget'))
}

async function openProcedureList(event: KeyboardEvent): Promise<void> {
  const tab = active.value
  if (!tab || event.isComposing || procedureShortcutBlocked(event.target)) return
  const generation = tab.generation
  const editVersion = tab.document.editVersion
  event.preventDefault()
  event.stopPropagation()
  if (event.repeat || !procedures.flush()) return

  await nextTick()
  if (mounted && active.value === tab && tab.generation === generation && tab.document.editVersion === editVersion &&
      !procedureShortcutBlocked(document.activeElement)) {
    procedureBar.value?.openQuickList()
  }
}

function onShortcut(event: KeyboardEvent): void {
  const editorTarget = event.target instanceof Element && event.target.closest('.code-viewer') &&
    !event.target.closest('.find-widget')
  const back = event.altKey && event.key === 'ArrowLeft'
  const go = !event.altKey && event.key === 'F12'
  const escape = !event.altKey && event.key === 'Escape' && definitions.busy.value
  if (!event.ctrlKey && !event.metaKey && !event.shiftKey && editorTarget && (go || back || escape)) {
    if (event.isComposing || document.querySelector('dialog[open]')) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat || transitionBlocked.value) return
    if (escape) definitions.cancel()
    else if (back) void definitions.back()
    else void definitions.goToDefinition(definitionScope.value)
    return
  }
  if (definitions.candidates.value.length) return
  if (!event.ctrlKey || event.altKey || event.metaKey) return
  const key = event.key.toLowerCase()
  if (event.shiftKey && key === 'o') {
    void openProcedureList(event)
    return
  }
  const searchShortcut = event.shiftKey && (key === 'f' || key === 'h')
  if (!searchShortcut && key !== 's' && (event.shiftKey || (key !== 'o' && key !== 'w'))) return
  event.preventDefault()
  event.stopPropagation()
  if (event.repeat || choice.value || searchPreview.value || document.querySelector('.procedure-dialog[open]')) return
  if (searchShortcut) void showSearch(key === 'h')
  else if (key === 'o') void openWorkspace()
  else if (key === 'w') {
    if (active.value) void closeTab(active.value.key)
  } else if (event.shiftKey) saveAll()
  else saveActive()
}

async function compile(configureOnly = false): Promise<void> {
  const project = target.value
  if (transitionBlocked.value || (!configureOnly && (!project || pendingCount.value))) return
  building.value = true
  buildMessage.value = ''
  try {
    if (configureOnly || !compiler.value) {
      const path = await window.workspace.chooseCompiler()
      if (!path) {
        buildMessage.value = 'Seleção cancelada.'
        return
      }
      compiler.value = path
    }
    if (configureOnly || !project || pendingCount.value || target.value !== project) return
    buildMessage.value = 'Compilando ' + project.name + '…'
    const output = await window.workspace.buildExe(project.build.id)
    buildMessage.value = 'EXE gerado em ' + output
  } catch (error) {
    buildMessage.value = formatError(error)
  } finally {
    building.value = false
  }
}

onMounted(() => {
  void window.workspace.compilerPath().then(path => { compiler.value ??= path })
  mounted = true
  removeCloseListener = window.workspace.onCloseRequested((token) => void onCloseRequested(token))
  window.addEventListener('keydown', onShortcut, true)
})
onBeforeUnmount(() => {
  mounted = false
  removeCloseListener?.()
  window.removeEventListener('keydown', onShortcut, true)
  resolveChoice('cancel')
  search.reset()
  session.clear()
})
</script>

<template>
  <div class="shell">
    <header class="toolbar">
      <div class="app-label">
        <span class="app-mark" aria-hidden="true">VB</span>
        <span>IDE VB6</span>
      </div>
      <div class="toolbar-actions">
        <button type="button" class="open-button" data-testid="open-workspace" :disabled="transitionBlocked" @click="openWorkspace">
          {{ opening ? 'Abrindo…' : 'Abrir projeto' }}
          <kbd aria-hidden="true">Ctrl+O</kbd>
        </button>
        <button type="button" class="open-button" data-testid="save-source" :disabled="saveBlocked || !draft?.dirty" @click="saveActive">
          {{ draft?.saving ? 'Salvando…' : 'Salvar' }}
          <kbd aria-hidden="true">Ctrl+S</kbd>
        </button>
        <button type="button" class="open-button" data-testid="save-all" :disabled="saveBlocked || !pendingCount" @click="saveAll">
          Salvar todos
          <kbd aria-hidden="true">Ctrl+Shift+S</kbd>
        </button>
        <button ref="searchButton" type="button" class="secondary-button toolbar-search-button" data-testid="search-open"
          aria-controls="project-search" :aria-expanded="searchVisible" aria-keyshortcuts="Control+Shift+F"
          :disabled="searchCommandBlocked" @click="showSearch(false)">
          Pesquisar
          <kbd aria-hidden="true">Ctrl+Shift+F</kbd>
        </button>
        <button type="button" class="secondary-button toolbar-search-button" data-testid="search-open-replace"
          aria-controls="project-search" :aria-expanded="searchVisible" aria-keyshortcuts="Control+Shift+H"
          :disabled="searchCommandBlocked" @click="showSearch(true)">
          Substituir
          <kbd aria-hidden="true">Ctrl+Shift+H</kbd>
        </button>
      </div>
    </header>

    <div v-if="openingError" class="open-error" role="alert">{{ openingError }}</div>

    <div class="workbench">
      <aside class="explorer" aria-labelledby="explorer-title">
        <h2 id="explorer-title">Explorador</h2>
        <section class="build-tools" aria-label="Compilação VB6">
          <div>
            <button class="open-button" data-testid="build-exe" type="button"
              :disabled="transitionBlocked || !target || !!pendingCount" @click="compile()">Gerar EXE</button>
            <button class="secondary-button" data-testid="choose-compiler" type="button"
              :disabled="transitionBlocked" :title="compiler || 'Selecionar VB6.EXE'"
              aria-label="Configurar caminho do VB6.EXE" @click="compile(true)">VB6.EXE…</button>
          </div>
          <small v-if="workspace && !target">Abra um projeto EXE ou um grupo com projeto inicial EXE válido.</small>
          <small v-else-if="pendingCount">Salve as alterações antes de compilar.</small>
          <small v-else-if="target" :title="target.path">{{ target.name }}</small>
          <details v-if="compiler"><summary>Compilador</summary>{{ compiler }}</details>
          <p v-if="buildMessage" role="status" data-testid="build-status">{{ buildMessage }}</p>
        </section>
        <p v-if="!workspace" class="aside-note">Nenhum projeto aberto.</p>

        <template v-else>
          <div class="workspace-heading" :title="workspace.path">{{ workspace.name }}</div>
          <details v-if="hasIssues" class="issues" open>
            <summary>{{ workspace.issues.length === 1 ? '1 aviso' : workspace.issues.length + ' avisos' }}</summary>
            <ul>
              <li v-for="(issue, index) in workspace.issues" :key="index">
                <strong :title="issue.path">{{ issue.path }}</strong>
                <span>{{ issue.message }}</span>
              </li>
            </ul>
          </details>
          <p v-if="!projectCount" class="aside-note">Nenhum projeto disponível neste grupo.</p>
          <details v-for="project in workspace.projects" :key="project.path" class="project" open>
            <summary :title="project.path">
              <span class="project-name">{{ project.name }}</span>
              <span v-if="project.startup" class="startup" title="Projeto de inicialização">Inicial</span>
            </summary>
            <ul v-if="project.files.length" class="files">
              <li v-for="file in project.files" :key="file.id">
                <button
                  type="button"
                  class="file"
                  data-testid="source-file"
                  :data-source-id="file.id"
                  :aria-current="active?.ids.includes(file.id) ? 'true' : undefined"
                  :disabled="tabSelectionBlocked"
                  :title="file.kind + ' · ' + file.path"
                  @click="selectSource(file)"
                >
                  <span class="file-extension" aria-hidden="true">{{ file.path.split('.').at(-1)?.toUpperCase() }}</span>
                  <span class="file-name">{{ file.name }}</span>
                </button>
              </li>
            </ul>
            <p v-else class="aside-note project-note">Nenhum componente de código declarado.</p>
          </details>
        </template>
      </aside>

      <main class="editor-pane" aria-label="Editor">
        <TabBar :tabs="tabs" :active-key="active?.key" panel-id="source-panel" @activate="activateTab" @close="closeTab" />
        <p v-if="transitionNotice" class="source-notice" role="status">{{ transitionNotice }}</p>
        <section v-if="savedCount !== undefined" class="save-feedback" aria-label="Resultado do salvamento">
          <p class="source-notice" data-testid="save-summary" role="status">
            {{ savedCount }} {{ savedCount === 1 ? 'arquivo salvo' : 'arquivos salvos' }} ·
            {{ pendingCount }} {{ pendingCount === 1 ? 'pendente' : 'pendentes' }}
          </p>
          <ul v-if="saveDetails.length" class="save-details">
            <li v-for="tab in saveDetails" :key="tab.key" :data-tab-result="tab.key"
              :data-testid="tab.document.failure ? 'save-failure' : 'save-pending'">
              <button type="button" class="save-target" :disabled="tabSelectionBlocked" @click="activateTab(tab.key)">
                {{ tab.file.path }}
              </button>
              <span v-if="tab.document.failure" class="save-failure-message">{{ tab.document.failure.message }}</span>
            </li>
          </ul>
        </section>
        <p v-if="activeSourceError" class="editor-alert" data-testid="source-error" role="alert">{{ activeSourceError }}</p>
        <p v-if="loading" class="source-notice" role="status">Lendo código-fonte…</p>
        <div v-if="active" id="source-panel" class="editor-panel" role="tabpanel" :aria-label="active.file.name">
          <header class="editor-header">
            <div class="source-name">
              <span class="file-name" :title="active.file.path">{{ active.file.name }}</span>
              <span class="kind">{{ active.file.kind }}</span>
            </div>
            <button v-if="alternateEncoding" type="button" class="secondary-button" data-testid="reinterpret-source"
              :disabled="transitionBlocked" @click="reopenSource('draft', alternateEncoding)">
              Reabrir como {{ alternateEncoding }}
            </button>
          </header>
          <div v-if="draft?.failure" class="editor-alert" data-testid="save-error" role="alert">
            <span>{{ draft.failure.message }}</span>
            <button v-if="draft.failure.code === 'conflict'" type="button" class="secondary-button"
              data-testid="reload-source" :disabled="transitionBlocked" @click="reopenSource('conflict')">Recarregar do disco…</button>
          </div>
          <DefinitionPicker :scope="definitionScope" :projects="workspace?.projects ?? []" :grouped="grouped"
            :locked="transitionBlocked" :can-back="definitions.canBack.value" :busy="definitions.busy.value"
            :partial="definitions.partial.value" :notice="definitions.notice.value" :candidates="definitions.candidates.value"
            @go="definitions.goToDefinition(definitionScope)" @back="definitions.back" @scope="changeScope"
            @choose="definitions.choose" @cancel="definitions.cancel" />
          <ProcedureBar ref="procedureBar" :index="procedures.index.value" :context="procedures.context.value"
            :locked="tabSelectionBlocked || loading || (!!active && !procedures.index.value)"
            @navigate="procedures.navigate" />
          <CodeViewer ref="viewer" :tabs="tabs" :active-key="active.key" :locked="locked"
            @tab-change="onEdit" @cursor-position="procedures.cursor" @selection-changed="definitions.selectionChanged" />
        </div>
        <div v-else ref="emptyArea" class="empty-area" tabindex="-1">
          <div v-if="!workspace" class="empty-message">
            <h1>Abra um projeto VB6</h1>
            <p>Selecione um arquivo .vbp ou .vbg para explorar o código-fonte.</p>
            <button type="button" class="open-button" :disabled="transitionBlocked" @click="openWorkspace">Selecionar arquivo</button>
          </div>
          <p v-else-if="!loading">Selecione um componente no explorador.</p>
        </div>
      </main>
    </div>

    <SearchPanel v-show="searchVisible" id="project-search" ref="searchPanel" :key="searchCatalog"
      :projects="workspace?.projects ?? []" :run="searchRun" :locked="searchLocked" :preview="searchPreview"
      @search="search.start" @cancel="search.cancel" @navigate="search.navigate"
      @prepare-preview="search.prepare" @confirm-preview="search.confirm" @cancel-preview="search.dismiss"
      @close="hideSearch" />

    <footer class="status-bar">
      <span v-if="workspace">
        {{ projectCount }} {{ projectCount === 1 ? 'projeto' : 'projetos' }}
        <span aria-hidden="true"> · </span>
        {{ fileCount }} {{ fileCount === 1 ? 'componente' : 'componentes' }}
      </span>
      <span v-if="draft" class="status-mode" data-testid="source-format">
        {{ draft.encoding }}{{ draft.assumed ? ' presumido' : '' }} · {{ draft.bom ? 'Com BOM' : 'Sem BOM' }} · {{ eolLabels[draft.eol] }}
      </span>
      <span v-if="draft?.dirty" class="dirty-indicator" data-testid="source-dirty" role="status">Alterações não salvas</span>
    </footer>

    <dialog ref="choiceDialog" class="draft-dialog" data-testid="draft-dialog" aria-labelledby="draft-title"
      aria-describedby="draft-description" @cancel.prevent="resolveChoice('cancel')" @close="onDialogClosed">
      <h2 id="draft-title">{{ choice?.mode === 'conflict' ? 'Recarregar do disco?' : 'Salvar alterações?' }}</h2>
      <p id="draft-description" v-if="choice?.mode === 'conflict'">
        Descartar o rascunho de {{ choice.tabs[0]?.file.path }} e abrir a versão atual do arquivo?
      </p>
      <template v-else-if="collectiveChoice">
        <p id="draft-description">{{ choice?.tabs.length }} arquivos têm alterações não salvas.</p>
        <ul class="draft-files" data-testid="draft-files">
          <li v-for="tab in choice?.tabs" :key="tab.key">{{ tab.file.path }}</li>
        </ul>
      </template>
      <p id="draft-description" v-else>
        {{ choice?.tabs[0]?.file.path }} tem alterações não salvas.
      </p>
      <div class="dialog-actions">
        <button ref="cancelButton" type="button" class="secondary-button" data-testid="draft-cancel" autofocus
          @click="resolveChoice('cancel')">Cancelar</button>
        <button type="button" class="secondary-button" data-testid="draft-discard" @click="resolveChoice('discard')">
          {{ choice?.mode === 'conflict' ? 'Descartar e recarregar' : collectiveChoice ? 'Descartar todos' : 'Descartar' }}
        </button>
        <button v-if="choice?.mode === 'draft'" type="button" class="open-button" data-testid="draft-save"
          @click="resolveChoice('save')">{{ collectiveChoice ? 'Salvar todos' : 'Salvar' }}</button>
      </div>
    </dialog>
  </div>
</template>
