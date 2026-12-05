<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { editor } from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import 'monaco-editor/editor/contrib/find/browser/findController.js'
import 'monaco-editor/languages/definitions/vb/register.js'
import { createEditorModels } from './editor-models.ts'
import type { OpenTab } from './tab-session.ts'
import type { SearchEdit, SearchHit } from '../../shared/search.ts'

const props = defineProps<{
  locked: boolean
  tabs: readonly OpenTab[]
  activeKey?: string
}>()
const emit = defineEmits<{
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

function syncModels(): void {
  models?.sync(props.tabs, props.activeKey)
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

defineExpose({ selectedText, matches, revealSearchHit, applySearchEdits })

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

watch(() => props.locked, (locked) => {
  viewer?.updateOptions({ readOnly: locked, domReadOnly: locked })
})

onBeforeUnmount(() => {
  models?.dispose()
  viewer?.dispose()
})
</script>

<template>
  <div ref="container" class="code-viewer" data-testid="source-editor"></div>
</template>
