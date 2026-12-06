import type { DefinitionHistory, DefinitionOrigin } from './definition-types.ts'

const HISTORY_LIMIT = 50

export function createDefinitionHistory(): DefinitionHistory {
  const entries: DefinitionOrigin[] = []

  return {
    push({ stamp, catalog, viewState, position }) {
      entries.push({ stamp: { ...stamp }, catalog, viewState: structuredClone(viewState), position: { ...position } })
      if (entries.length > HISTORY_LIMIT) entries.shift()
    },
    peekValid(isValid) {
      let origin = entries.at(-1)
      while (origin && !isValid(origin)) {
        entries.pop()
        origin = entries.at(-1)
      }
      return origin
    },
    confirm(origin) {
      if (entries.at(-1) !== origin) return false
      entries.pop()
      return true
    },
    clear() {
      entries.length = 0
    },
  }
}
