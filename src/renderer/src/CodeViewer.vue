<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { editor } from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import 'monaco-editor/editor/contrib/find/browser/findController.js'
import 'monaco-editor/languages/definitions/vb/register.js'
import { createEditorModels } from './editor-models.ts'
import { sameStamp, stampOf } from './procedure-controller.ts'
import type { DocumentStamp, ProcedureCursorEvent, ProcedurePosition } from './procedure-types.ts'
import type { OpenTab } from './tab-session.ts'
import type { DefinitionOrigin } from './definition-types.ts'
import type { Workspace } from '../../shared/workspace.ts'
import type { SearchEdit, SearchHit } from '../../shared/search.ts'

const props = defineProps<{
  locked: boolean
  tabs: readonly OpenTab[]
  activeKey?: string
}>()
const emit = defineEmits<{
  'selection-changed': []
  'cursor-position': [event: ProcedureCursorEvent]
  'tab-change': [key: string, generation: number, text: string, event: editor.IModelContentChangedEvent,
    previousVersion: number, version: number]
}>()
const container = ref<HTMLDivElement>()
let viewer: editor.IStandaloneCodeEditor | undefined
let models: ReturnType<typeof createEditorModels<editor.ITextModel, editor.ICodeEditorViewState,
  editor.IModelContentChangedEvent>> | undefined

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

editor.defineTheme('ide-vb', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: '82aaff' },
    { token: 'comment', foreground: '8f9b87' },
    { token: 'string', foreground: 'e7ba85' },
  ],
  colors: {
    'editor.background': '#17191c',
    'editorLineNumber.foreground': '#889096',
    'editorGutter.background': '#17191c',
  },
})

function createSourceModel(text: string): editor.ITextModel {
  const model = editor.createModel('', 'vb')
  model.setEOL(editor.EndOfLineSequence.LF)
  model.updateOptions({ trimAutoWhitespace: false })
  // Creating the model from the body directly would make Monaco consume a leading U+FEFF.
  model.applyEdits([{
    range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 },
    text,
  }])
  return model
}

let syncing = false
let cursorListener: { dispose(): void } | undefined
let selectionListener: { dispose(): void } | undefined

function attachedTab() {
  const tab = props.tabs.find(item => item.key === props.activeKey)
  if (!tab || !models || !viewer || syncing) return
  const model = models.lookup(tab.key, tab.generation)
  if (model && model === viewer.getModel()) return { stamp: stampOf(tab), model }
}

function publishCursor() {
  const active = attachedTab()
  const position = viewer?.getPosition()
  if (active && position) emit('cursor-position', { stamp: active.stamp, position })
}

function syncModels(): void {
  syncing = true
  try {
    models?.sync(props.tabs, props.activeKey)
  } finally {
    syncing = false
  }
  publishCursor()
}

function revealProcedure(stamp: DocumentStamp, position: ProcedurePosition): boolean {
  const active = attachedTab()
  if (!active || props.locked || !viewer || !sameStamp(stamp, active.stamp)) return false
  const { lineNumber, column } = position
  if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > active.model.getLineCount() ||
      !Number.isInteger(column) || column < 1 || column > active.model.getLineMaxColumn(lineNumber)) return false
  viewer.setPosition(position)
  viewer.revealLineInCenterIfOutsideViewport(lineNumber)
  viewer.focus()
  return true
}

function captureDefinitionOrigin(catalog: Workspace): DefinitionOrigin | null {
  const active = attachedTab()
  const position = viewer?.getPosition()
  const viewState = viewer?.saveViewState()
  if (!active || !position || !viewState || props.locked) return null
  return { catalog, stamp: active.stamp, position, viewState }
}

function restoreDefinitionOrigin(origin: DefinitionOrigin): boolean {
  const active = attachedTab()
  if (!viewer || props.locked || !active || !sameStamp(origin.stamp, active.stamp)) return false
  // O cabeçalho pode mudar de altura antes de o ResizeObserver do Monaco rodar.
  viewer.layout(container.value?.getBoundingClientRect())
  viewer.restoreViewState(origin.viewState)
  viewer.focus()
  return true
}

function selectedText(): string | undefined {
  const selection = viewer?.getSelection()
  if (!selection || selection.isEmpty() || selection.startLineNumber !== selection.endLineNumber) return
  return viewer?.getModel()?.getValueInRange(selection)
}

function matches(key: string, generation: number, text: string): boolean {
  return models?.lookup(key, generation)?.getValue() === text
}

function revealSearchHit(key: string, generation: number, hit: SearchHit): boolean {
  const model = models?.lookup(key, generation)
  if (!viewer || !model || viewer.getModel() !== model) return false
  const start = model.getPositionAt(hit.start)
  const end = model.getPositionAt(hit.end)
  const range = { startLineNumber: start.lineNumber, startColumn: start.column,
    endLineNumber: end.lineNumber, endColumn: end.column }
  if (model.getValueInRange(range) !== hit.matched) return false
  viewer.setSelection(range)
  viewer.revealRangeInCenter(range)
  viewer.focus()
  return true
}

function applySearchEdits(key: string, generation: number, edits: readonly SearchEdit[]): boolean {
  const model = models?.lookup(key, generation)
  if (!model) return false
  const changes = edits.map(edit => {
    const start = model.getPositionAt(edit.start)
    const end = model.getPositionAt(edit.end)
    return { text: edit.text, range: { startLineNumber: start.lineNumber, startColumn: start.column,
      endLineNumber: end.lineNumber, endColumn: end.column } }
  })
  model.pushStackElement()
  model.pushEditOperations(null, changes, () => null)
  model.pushStackElement()
  return true
}

defineExpose({
  selectedText, matches, revealSearchHit, applySearchEdits, revealProcedure,
  captureDefinitionOrigin, restoreDefinitionOrigin, revealDefinition: revealProcedure,
})

onMounted(() => {
  if (!container.value) return
  const instance = editor.create(container.value, {
    model: null,
    theme: 'ide-vb',
    readOnly: props.locked,
    domReadOnly: props.locked,
    unusualLineTerminators: 'off',
    automaticLayout: true,
    ariaLabel: 'Código-fonte Visual Basic 6',
    fontFamily: '"Cascadia Mono", Consolas, monospace',
    fontSize: 14,
    lineHeight: 23,
    minimap: { enabled: false },
    padding: { top: 17 },
    scrollBeyondLastLine: false,
  })
  viewer = instance
  cursorListener = instance.onDidChangeCursorPosition(publishCursor)
  selectionListener = instance.onDidChangeCursorSelection(() => {
    if (attachedTab()) emit('selection-changed')
  })
  models = createEditorModels<editor.ITextModel, editor.ICodeEditorViewState, editor.IModelContentChangedEvent>({
    createModel: createSourceModel,
    setModel: (model) => instance.setModel(model),
    saveViewState: () => instance.saveViewState(),
    restoreViewState: (state) => instance.restoreViewState(state),
  }, (key, generation, text, event, previousVersion, version) => {
    emit('tab-change', key, generation, text, event, previousVersion, version)
  })
  syncModels()
})

watch(() => [props.tabs.map((tab) => [tab.key, tab.generation]), props.activeKey], syncModels)
watch(() => props.tabs.find(tab => tab.key === props.activeKey)?.document.editVersion,
  publishCursor, { flush: 'post' })

watch(() => props.locked, (locked) => {
  viewer?.updateOptions({ readOnly: locked, domReadOnly: locked })
})

onBeforeUnmount(() => {
  cursorListener?.dispose()
  selectionListener?.dispose()
  models?.dispose()
  viewer?.dispose()
})
</script>

<template>
  <div ref="container" class="code-viewer" data-testid="source-editor"></div>
</template>
