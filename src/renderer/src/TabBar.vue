<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { OpenTab } from './tab-session.ts'

const props = defineProps<{ tabs: readonly OpenTab[]; activeKey?: string; panelId?: string }>()
const emit = defineEmits<{ activate: [key: string]; close: [key: string] }>()
const strip = ref<HTMLDivElement>()
let resizeObserver: ResizeObserver | undefined

const items = computed(() => {
  const byName = new Map<string, string[][]>()
  const labels = props.tabs.map((tab) => {
    const name = tab.file.name.toLowerCase()
    const folders = tab.file.path.replaceAll('/', '\\').split('\\').slice(0, -1)
    const peers = byName.get(name) ?? []
    peers.push(folders)
    byName.set(name, peers)
    return { tab, folders, peers }
  })
  const suffix = (folders: string[], size: number) => folders.slice(-size).join('\\')

  return labels.map(({ tab, folders, peers }) => {
    if (peers.length === 1) return { tab, folder: '' }

    let size = 1
    while (size < folders.length && peers.some((peer) =>
      peer !== folders && suffix(peer, size).toLowerCase() === suffix(folders, size).toLowerCase())) {
      size++
    }

    return { tab, folder: suffix(folders, size) }
  })
})

function tabButton(key: string | undefined): HTMLButtonElement | undefined {
  const index = props.tabs.findIndex((tab) => tab.key === key)
  return strip.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index]
}

function revealActive(): void {
  tabButton(props.activeKey)?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function onTabKey(event: KeyboardEvent, key: string, index: number): void {
  if (event.altKey || event.ctrlKey || event.metaKey) return

  const count = props.tabs.length
  let destination: number
  switch (event.key) {
    case 'ArrowLeft':
      destination = (index + count - 1) % count
      break
    case 'ArrowRight':
      destination = (index + 1) % count
      break
    case 'Home':
      destination = 0
      break
    case 'End':
      destination = count - 1
      break
    case 'Delete':
      event.preventDefault()
      if (!event.repeat) emit('close', key)
      return
    default: return
  }

  event.preventDefault()
  const target = props.tabs[destination].key
  tabButton(target)?.focus({ preventScroll: true })
  if (target !== props.activeKey) emit('activate', target)
}

watch(() => props.tabs, async (tabs) => {
  const focused = document.activeElement
  if (!focused || !strip.value?.contains(focused)) return
  const key = focused.closest<HTMLElement>('[data-tab-key]')?.dataset.tabKey
  if (key === undefined || tabs.some((tab) => tab.key === key)) return

  await nextTick()
  if (document.activeElement === document.body) {
    // Let the window choose the empty-state focus when the last tab closes.
    tabButton(props.activeKey)?.focus({ preventScroll: true })
  }
})

watch([() => props.activeKey, items], revealActive, { flush: 'post' })
onMounted(() => {
  revealActive()
  if (!strip.value) return
  resizeObserver = new ResizeObserver(revealActive)
  resizeObserver.observe(strip.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <div v-show="items.length" ref="strip" class="tab-strip" role="tablist" aria-label="Fontes abertos"
    data-testid="source-tab-bar">
    <div v-for="({ tab, folder }, index) in items" :key="tab.key" role="presentation"
      class="source-tab" :class="{ active: tab.key === activeKey }" :data-tab-key="tab.key"
      data-testid="source-tab-item" :title="tab.file.path">
      <button type="button" role="tab" class="tab-select" data-testid="source-tab"
        :tabindex="tab.key === activeKey ? 0 : -1" :aria-selected="tab.key === activeKey"
        :aria-controls="tab.key === activeKey ? panelId : undefined" :aria-description="tab.file.path"
        :aria-label="[tab.file.name, folder, tab.document.dirty && 'Alterações não salvas',
          tab.document.failure && 'Falha ao salvar'].filter(Boolean).join(', ')"
        @click="emit('activate', tab.key)" @keydown="onTabKey($event, tab.key, index)">
        <span class="tab-label">
          <span class="tab-name">{{ tab.file.name }}</span>
          <span v-if="folder" class="tab-folder">{{ folder }}</span>
        </span>
        <span class="tab-status" aria-hidden="true">
          <span v-if="tab.document.dirty" class="tab-dirty" data-testid="source-tab-dirty"
            title="Alterações não salvas"></span>
          <span v-if="tab.document.failure" class="tab-error" data-testid="source-tab-error"
            :title="tab.document.failure.message">!</span>
        </span>
      </button>
      <button type="button" class="tab-close" tabindex="-1" data-testid="source-tab-close"
        :aria-label="`Fechar ${tab.file.name}${folder ? `, ${folder}` : ''}`"
        :title="`Fechar ${tab.file.path}`" @click="emit('close', tab.key)">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.tab-strip {
  display: flex;
  flex: 0 0 auto;
  min-width: 0;
  overflow-x: auto;
  border-bottom: 1px solid var(--border);
  background: #151719;
}

.source-tab {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  max-width: min(18rem, 100%);
  min-height: 2.75rem;
  border-right: 1px solid var(--border);
  border-bottom: 2px solid transparent;
  color: var(--muted);
}

.source-tab.active {
  border-bottom-color: var(--accent);
  background: var(--panel);
  color: #e9ecee;
}

.tab-select, .tab-close {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.tab-select {
  display: flex;
  flex: 1;
  align-self: stretch;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  min-width: 0;
  padding: 0.3rem 0.1rem 0.3rem 0.75rem;
  text-align: left;
}

.tab-label { min-width: 0; }
.tab-name, .tab-folder {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tab-folder { color: var(--muted); font-size: 0.8rem; }

.tab-status {
  display: flex;
  flex: 0 0 1.5rem;
  align-items: center;
  justify-content: flex-end;
  gap: 0.3rem;
}
.tab-dirty {
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--accent);
}
.tab-error { color: #ffb3ab; font-weight: 700; }

.tab-close {
  flex: 0 0 1.75rem;
  min-height: 1.75rem;
  margin: 0 0.2rem;
  padding: 0;
  border-radius: 4px;
  font-size: 1.2rem;
  line-height: 1;
}
.tab-select:hover, .tab-close:hover { background: #ffffff14; }
.tab-select:focus-visible, .tab-close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
</style>
