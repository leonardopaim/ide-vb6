<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { Project } from '../../shared/workspace.ts'
import type { DefinitionKind, DefinitionListCandidate, DefinitionListEvents, DefinitionScope } from './definition-types.ts'

const props = defineProps<{
  candidates: readonly DefinitionListCandidate[]
  projects: readonly Project[]
  scope: DefinitionScope
  locked: boolean
  busy: boolean
  canBack: boolean
  partial: boolean
  grouped: boolean
  notice: string
}>()
const emit = defineEmits<DefinitionListEvents & { go: []; back: []; scope: [value: DefinitionScope] }>()

const kindLabels: Record<DefinitionKind, string> = {
  sub: 'Sub', function: 'Function', 'property-get': 'Property Get', 'property-let': 'Property Let',
  'property-set': 'Property Set', parameter: 'Parâmetro', variable: 'Variável', constant: 'Constante',
  type: 'Type', field: 'Campo', enum: 'Enum', 'enum-member': 'Membro de Enum', component: 'Componente',
}
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const projectLabels = computed(() => {
  const groups = new Map<string, Project[]>()
  for (const project of props.projects) {
    const name = project.name.toLowerCase()
    const group = groups.get(name)
    if (group) group.push(project)
    else groups.set(name, [project])
  }

  const labels = new Map<Project, string>()
  for (const group of groups.values()) {
    if (group.length === 1) {
      const [project] = group
      labels.set(project, project.name)
      continue
    }
    const paths = group.map(({ path }) => path.split(/[\\/]/))
    const shared = paths[0].slice(0, -1).findIndex((part, index) =>
      paths.some(path => path[index]?.toLowerCase() !== part.toLowerCase()))
    group.forEach((project, index) => {
      const relative = paths[index].slice(shared < 0 ? paths[0].length - 1 : shared).join('/')
      labels.set(project, `${project.name} · ${relative}`)
    })
  }
  return props.projects.map(project => labels.get(project) ?? project.name)
})

const scopeValue = computed(() => props.scope.kind === 'project' ? String(props.scope.projectIndex) : props.scope.kind)
const status = computed(() => props.busy ? 'Buscando definição…' : props.notice)

function changeScope(event: Event): void {
  const { value } = event.target as HTMLSelectElement
  if (props.locked) return
  if (value === 'active' || value === 'all') emit('scope', { kind: value })
  else if (props.projects[Number(value)]) emit('scope', { kind: 'project', projectIndex: Number(value) })
}

const dialog = ref<HTMLDialogElement>()
const list = ref<HTMLUListElement>()
const titleId = useId()
const partialId = useId()
const listId = useId()
const requestId = computed(() => props.locked || props.busy ? undefined : props.candidates[0]?.requestId)
const openRequest = ref<number>()
const showing = computed(() => openRequest.value !== undefined && openRequest.value === requestId.value)
const selectedIndex = ref(0)
let lastEditorFocus: HTMLElement | undefined
let previousFocus: HTMLElement | undefined

const rows = computed(() => {
  if (!showing.value) return []
  const entries = props.candidates.filter(item => item.requestId === openRequest.value).map(candidate => {
    const projects = candidate.projectIndexes.map(index => projectLabels.value[index]).filter(Boolean)
      .sort(collator.compare).join(', ')
    const location = JSON.stringify([projects.toLowerCase(), candidate.fileName.toLowerCase(), candidate.position.lineNumber])
    return { candidate, projects, location }
  })
  const counts = new Map<string, number>()
  for (const { location } of entries) counts.set(location, (counts.get(location) ?? 0) + 1)
  return entries.sort((a, b) => collator.compare(a.projects, b.projects) ||
    collator.compare(a.candidate.fileName, b.candidate.fileName) ||
    a.candidate.position.lineNumber - b.candidate.position.lineNumber ||
    a.candidate.position.column - b.candidate.position.column ||
    collator.compare(kindLabels[a.candidate.kind], kindLabels[b.candidate.kind]))
    .map(entry => ({ ...entry, showColumn: counts.get(entry.location) !== 1 }))
})
const selected = computed(() => rows.value[selectedIndex.value])

function optionId(index: number): string {
  return `${listId}-${index}`
}

function rememberEditorFocus(event: FocusEvent): void {
  if (event.target instanceof HTMLElement && event.target.closest('.code-viewer')) lastEditorFocus = event.target
}

function focusedElement(): HTMLElement | undefined {
  return document.activeElement instanceof HTMLElement ? document.activeElement : undefined
}

function closeList(restoreFocus: boolean): void {
  const focus = previousFocus
  previousFocus = undefined
  openRequest.value = undefined
  if (dialog.value?.open) dialog.value.close()
  if (restoreFocus && focus?.isConnected) focus.focus({ preventScroll: true })
}

watch([dialog, requestId], ([element, id]) => {
  if (openRequest.value !== undefined) closeList(false)
  if (!element || id === undefined) return
  previousFocus = lastEditorFocus?.isConnected ? lastEditorFocus : focusedElement()
  selectedIndex.value = 0
  openRequest.value = id
  element.showModal()
  list.value?.focus({ preventScroll: true })
}, { flush: 'post' })

watch(selected, (entry) => {
  if (entry) list.value?.children[selectedIndex.value]?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })

function cancelList(): void {
  if (!showing.value) return
  closeList(true)
  emit('cancel')
}

function cancelSearch(): void {
  if (!props.busy) return
  emit('cancel')
  if (lastEditorFocus?.isConnected) lastEditorFocus.focus({ preventScroll: true })
}

function onSearchEscape(event: KeyboardEvent): void {
  if (!props.busy || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
    event.metaKey || event.shiftKey) return
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) cancelSearch()
}

function choose(candidate: DefinitionListCandidate): void {
  if (!showing.value || candidate.requestId !== requestId.value || !props.candidates.includes(candidate)) return
  closeList(false)
  emit('choose', { requestId: candidate.requestId, candidateId: candidate.id })
}

function onListKey(event: KeyboardEvent): void {
  if (!showing.value || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  switch (event.key) {
    case 'ArrowDown':
      selectedIndex.value = (selectedIndex.value + 1) % rows.value.length
      break
    case 'ArrowUp':
      selectedIndex.value = (selectedIndex.value - 1 + rows.value.length) % rows.value.length
      break
    case 'Enter':
      if (!event.repeat && selected.value) choose(selected.value.candidate)
      break
    default: return
  }
  event.preventDefault()
  event.stopPropagation()
}

onMounted(() => {
  const focus = focusedElement()
  if (focus?.closest('.code-viewer')) lastEditorFocus = focus
  document.addEventListener('focusin', rememberEditorFocus)
})
onBeforeUnmount(() => {
  document.removeEventListener('focusin', rememberEditorFocus)
  closeList(false)
})
</script>

<template>
  <div class="definition-bar" role="group" aria-label="Navegação por definição" @keydown.esc="onSearchEscape">
    <button type="button" aria-keyshortcuts="F12" :disabled="locked || busy" @click="emit('go')">
      Ir para definição <kbd aria-hidden="true">F12</kbd>
    </button>
    <button type="button" aria-keyshortcuts="Alt+ArrowLeft" :disabled="locked || busy || !canBack" @click="emit('back')">
      Voltar <kbd aria-hidden="true">Alt+Esquerda</kbd>
    </button>
    <select v-if="grouped" aria-label="Escopo da definição" data-testid="definition-scope"
      :value="scopeValue" :disabled="locked" @change="changeScope">
      <option value="active">Projeto da aba ativa</option>
      <option value="all">Todos os projetos</option>
      <option v-for="(project, index) in projects" :key="index" :value="index" :title="project.path">
        {{ projectLabels[index] }}
      </option>
    </select>
    <span class="definition-status" role="status" :title="status">{{ status }}</span>
    <button v-if="busy" type="button" @click="cancelSearch">Cancelar busca</button>
  </div>

  <dialog ref="dialog" class="definition-dialog" :aria-labelledby="titleId"
    :aria-describedby="partial ? partialId : undefined" @cancel.prevent="cancelList">
    <div class="definition-dialog-header">
      <h2 :id="titleId">Escolher definição</h2>
      <button type="button" @click="cancelList">Cancelar</button>
    </div>
    <p v-if="partial" :id="partialId" class="definition-partial" role="status">
      Busca incompleta. Alguns arquivos não puderam ser lidos.
    </p>
    <ul ref="list" class="definition-list" role="listbox" aria-label="Definições encontradas" tabindex="0" autofocus
      :aria-activedescendant="selected ? optionId(selectedIndex) : undefined" @keydown="onListKey">
      <li v-for="({ candidate, projects: projectNames, showColumn }, index) in rows"
        :id="optionId(index)" :key="candidate.id" role="option" data-testid="definition-option"
        :aria-selected="index === selectedIndex" @click="choose(candidate)">
        <span>{{ candidate.name }}</span>
        <small>
          {{ projectNames }} · {{ candidate.fileName }} · {{ kindLabels[candidate.kind] }} · linha
          {{ candidate.position.lineNumber }}<template v-if="showColumn">, coluna {{ candidate.position.column }}</template>
        </small>
      </li>
    </ul>
  </dialog>
</template>

<style scoped>
.definition-bar {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 0 0 auto;
  min-width: 0;
  padding: 0.25rem 0.75rem;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
  font-size: 0.85rem;
}

.definition-bar button, .definition-bar select, .definition-dialog button {
  min-height: 1.65rem;
  padding: 0.15rem 0.4rem;
  border: 1px solid #4a5055;
  border-radius: 4px;
  background: #151719;
  color: inherit;
  font: inherit;
  white-space: nowrap;
}

.definition-bar select { flex: 0 1 auto; min-width: 0; max-width: 14rem; text-overflow: ellipsis; }
.definition-bar :disabled { color: var(--muted); opacity: 0.65; }
.definition-bar button:not(:disabled), .definition-dialog button { cursor: pointer; }
.definition-bar kbd { margin-inline-start: 0.2rem; color: var(--muted); font: inherit; font-size: 0.85em; }
.definition-status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.definition-status:empty { position: absolute; }
.definition-bar :focus-visible, .definition-dialog :focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

.definition-dialog {
  width: min(36rem, calc(100% - 2rem));
  max-height: calc(100% - 2rem);
  padding: 0.85rem;
  border: 1px solid #4a5055;
  border-radius: 6px;
  background: var(--panel);
  color: #e9ecee;
}

.definition-dialog[open] { display: flex; flex-direction: column; gap: 0.5rem; }
.definition-dialog::backdrop { background: #0008; }
.definition-dialog-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.definition-dialog h2 { margin: 0; font-size: 1.05rem; }
.definition-partial { margin: 0; color: var(--muted); }
.definition-list { min-height: 0; max-height: 48vh; overflow: auto; margin: 0; padding: 0.15rem; list-style: none; }
.definition-list li { padding: 0.4rem 0.55rem; cursor: pointer; overflow-wrap: anywhere; }
.definition-list li:hover { background: #30363a; }
.definition-list [aria-selected="true"] { background: #32493f; outline: 1px solid var(--accent); outline-offset: -1px; }
.definition-list small { display: block; color: var(--muted); }
</style>
