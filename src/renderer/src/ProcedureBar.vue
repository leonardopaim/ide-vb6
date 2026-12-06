<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { filterQuickProcedures, procedureObjects, procedureSelect, quickProcedures } from './procedure-presentation.ts'
import { DECLARATIONS_TARGET_ID, GENERAL_OBJECT_ID } from './procedure-types.ts'
import type { DocumentStamp, ProcedureBarEvents, ProcedureBarMethods, ProcedureBarProps } from './procedure-types.ts'

const props = defineProps<ProcedureBarProps>()
const emit = defineEmits<ProcedureBarEvents>()

const manualChoice = shallowRef<{ objectId: string; targetId: string | null }>()
const objects = computed(() => props.index ? procedureObjects(props.index) : [])
const objectId = computed(() => manualChoice.value?.objectId ?? props.context?.objectId ?? GENERAL_OBJECT_ID)
const targetId = computed(() => manualChoice.value
  ? manualChoice.value.targetId
  : props.context?.procedureId ?? DECLARATIONS_TARGET_ID)
const selection = computed(() => props.index ? procedureSelect(props.index, objectId.value, targetId.value) : null)
const canUseBar = computed(() => props.index !== null && !props.locked)
const unavailable = computed(() => props.locked ? 'Atualizando procedimentos…' : 'Nenhum documento aberto')
const fullName = computed(() => selection.value?.options.find(({ id }) => id === selection.value?.value)?.fullName)
const objectValue = computed({
  get: () => canUseBar.value ? objectId.value : '',
  set: selectObject,
})
const procedureValue = computed({
  get: () => canUseBar.value ? (selection.value?.value ?? '') : '',
  set: chooseProcedure,
})

watch([() => props.index, () => props.context, () => props.context?.objectId, () => props.context?.procedureId], () => {
  manualChoice.value = undefined
})

function selectObject(id: string): void {
  if (canUseBar.value && objects.value.some((object) => object.id === id)) {
    manualChoice.value = { objectId: id, targetId: null }
  }
}

function chooseProcedure(id: string): void {
  if (!props.index || props.locked || !selection.value?.options.some((option) => option.id === id)) return
  manualChoice.value = { objectId: objectId.value, targetId: id }
  emit('navigate', { stamp: props.index.stamp, targetId: id })
}

const dialog = ref<HTMLDialogElement>()
const filterInput = ref<HTMLInputElement>()
const results = ref<HTMLUListElement>()
const titleId = useId()
const listId = useId()
const quickStamp = shallowRef<DocumentStamp>()
let previousFocus: HTMLElement | null = null
const filter = ref('')
const highlightedIndex = ref(0)
const entries = computed(() => props.index ? quickProcedures(props.index) : [])
const visible = computed(() => filterQuickProcedures(entries.value, filter.value))
const highlighted = computed(() => visible.value[highlightedIndex.value])
const activeOptionId = computed(() => highlighted.value ? optionId(highlightedIndex.value) : undefined)

function optionId(index: number): string {
  return `${listId}-${index}`
}

function sameStamp(a: DocumentStamp, b: DocumentStamp): boolean {
  return a.key === b.key && a.generation === b.generation && a.editVersion === b.editVersion
}

const quickIsCurrent = computed(() => !!quickStamp.value && !!props.index && !props.locked &&
  sameStamp(quickStamp.value, props.index.stamp))

watch(quickIsCurrent, (current) => {
  if (!current) cancelQuickList()
})
watch(filter, () => { highlightedIndex.value = 0 })
watch([quickStamp, activeOptionId], () => {
  if (quickStamp.value && highlighted.value) {
    results.value?.children[highlightedIndex.value]?.scrollIntoView({ block: 'nearest' })
  }
}, { flush: 'post' })

function openQuickList(): void {
  if (!props.index || props.locked || !dialog.value || quickStamp.value) return
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  quickStamp.value = { ...props.index.stamp }
  filter.value = ''
  highlightedIndex.value = 0
  dialog.value.showModal()
  filterInput.value?.focus({ preventScroll: true })
}

function closeQuickList(restoreFocus: boolean): void {
  const previous = previousFocus
  previousFocus = null
  quickStamp.value = undefined
  dialog.value?.close()
  if (restoreFocus && previous?.isConnected) previous.focus({ preventScroll: true })
}

function cancelQuickList(): void {
  if (!quickStamp.value) return
  closeQuickList(true)
  emit('cancel')
}

function confirmQuickList(id: string): void {
  const stamp = quickStamp.value
  if (!stamp) return
  if (!quickIsCurrent.value) {
    cancelQuickList()
    return
  }
  if (!visible.value.some((entry) => entry.id === id)) return
  closeQuickList(false)
  emit('navigate', { stamp, targetId: id })
}

function onQuickKey(event: KeyboardEvent): void {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return

  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp': {
      const count = visible.value.length
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (count) highlightedIndex.value = (highlightedIndex.value + step + count) % count
      break
    }
    case 'Enter':
      if (!event.repeat && highlighted.value) confirmQuickList(highlighted.value.id)
      break
    case 'Escape':
      cancelQuickList()
      break
    default: return
  }
  event.preventDefault()
  event.stopPropagation()
}

onBeforeUnmount(() => {
  if (quickStamp.value) closeQuickList(true)
})
defineExpose<ProcedureBarMethods>({ openQuickList })
</script>

<template>
  <div class="procedure-bar" role="group" aria-label="Navegação por procedimentos" :aria-busy="locked">
    <label class="procedure-field">
      <span>Objeto</span>
      <select v-model="objectValue" data-testid="procedure-object" :disabled="!canUseBar">
        <option v-if="!canUseBar" value="" disabled>{{ unavailable }}</option>
        <option v-for="object in objects" :key="object.id" :value="object.id">
          {{ object.label }}{{ object.instanceName && object.instanceName !== object.label ? ' · ' + object.instanceName : '' }}
        </option>
      </select>
    </label>
    <label class="procedure-field">
      <span>Procedimento</span>
      <select v-model="procedureValue" data-testid="procedure-select"
        :title="canUseBar ? fullName : undefined" :disabled="!canUseBar || selection?.disabled">
        <option v-if="!canUseBar || !selection?.value" value="" disabled>
          {{ canUseBar ? selection?.placeholder : unavailable }}
        </option>
        <option v-for="option in selection?.options" :key="option.id" :value="option.id" :title="option.fullName">
          {{ option.label }}
        </option>
      </select>
    </label>
    <button type="button" class="procedure-button" :disabled="!procedureValue"
      aria-label="Ir para o procedimento selecionado" @click="chooseProcedure(procedureValue)">Ir</button>
  </div>

  <dialog ref="dialog" class="procedure-dialog" :aria-labelledby="titleId" @cancel.prevent="cancelQuickList">
    <div class="procedure-dialog-header">
      <h2 :id="titleId">Ir para procedimento</h2>
      <button type="button" class="procedure-button" @click="cancelQuickList">Cancelar</button>
    </div>
    <input ref="filterInput" v-model="filter" data-testid="procedure-filter" type="text" autofocus
      placeholder="Filtrar procedimentos" aria-label="Filtrar procedimentos" role="combobox"
      aria-autocomplete="list" :aria-expanded="!!quickStamp" :aria-controls="listId"
      :aria-activedescendant="activeOptionId" @keydown="onQuickKey" />
    <p v-if="quickStamp && !visible.length" class="procedure-empty" role="status">Nenhum procedimento encontrado</p>
    <ul :id="listId" ref="results" class="procedure-results" role="listbox" aria-label="Procedimentos">
      <template v-if="quickStamp">
        <li v-for="(entry, position) in visible" :id="optionId(position)" :key="entry.id"
          role="option" data-testid="procedure-option" :aria-selected="position === highlightedIndex"
          class="procedure-option" @mousedown.prevent @click="confirmQuickList(entry.id)">
          <span>{{ entry.label }}</span>
          <small>{{ entry.objectLabel }} · {{ entry.kindLabel }} · linha {{ entry.lineNumber }}
            <template v-if="entry.searchLabel !== entry.fullName"> · {{ entry.fullName }}</template>
          </small>
        </li>
      </template>
    </ul>
  </dialog>
</template>

<style scoped>
.procedure-bar {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  align-items: end;
  gap: 0.5rem;
  flex: 0 0 auto;
  padding: 0.4rem 0.75rem;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
}

.procedure-field {
  display: grid;
  min-width: 0;
  gap: 0.15rem;
  color: var(--muted);
  font-size: 0.85rem;
}

.procedure-field select, .procedure-button, .procedure-dialog input {
  min-height: 2rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid #4a5055;
  border-radius: 4px;
  background: #151719;
  color: #e9ecee;
  font: inherit;
}

.procedure-field select { min-width: 0; width: 100%; font-size: 1rem; }
.procedure-field select:disabled { color: var(--muted); }
.procedure-button:not(:disabled) { cursor: pointer; }
.procedure-field select:focus-visible, .procedure-button:focus-visible, .procedure-dialog input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.procedure-dialog {
  width: min(36rem, calc(100% - 2rem));
  max-height: calc(100% - 2rem);
  padding: 0.85rem;
  border: 1px solid #4a5055;
  border-radius: 6px;
  background: var(--panel);
  color: #e9ecee;
}

.procedure-dialog[open] { display: flex; flex-direction: column; gap: 0.5rem; }
.procedure-dialog::backdrop { background: #0008; }
.procedure-dialog-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.procedure-dialog h2 { margin: 0; font-size: 1.05rem; }
.procedure-results { min-height: 0; max-height: 48vh; overflow: auto; margin: 0; padding: 0; list-style: none; }
.procedure-option { padding: 0.4rem 0.55rem; cursor: pointer; overflow-wrap: anywhere; }
.procedure-option:hover { background: #30363a; }
.procedure-option[aria-selected="true"] { background: #32493f; outline: 1px solid var(--accent); outline-offset: -1px; }
.procedure-option small { display: block; color: var(--muted); }
.procedure-empty { margin: 0.35rem 0; color: var(--muted); }
</style>
