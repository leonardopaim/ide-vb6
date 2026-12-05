import { confirmDraftDeparture, type DraftChoice } from './document-state.ts'
import type { OpenTab } from './tab-session.ts'

type PendingTabs = readonly OpenTab[]

/** The caller commits a discard only once the destination has opened successfully. */
export async function prepareDeparture(
  tabs: PendingTabs,
  choose: (dirty: PendingTabs) => Promise<DraftChoice>,
  save: (dirty: PendingTabs) => Promise<void>,
): Promise<boolean> {
  if (tabs.some(tab => tab.document.saving)) return false
  const dirty = tabs.filter(tab => tab.document.dirty)
  if (!dirty.length) return true

  const versions = tabs.map(tab => [tab.generation, tab.document.editVersion] as const)
  const unchanged = () => tabs.every((tab, index) =>
    tab.generation === versions[index][0] && tab.document.editVersion === versions[index][1] &&
    !tab.document.saving)
  const savePending = async () => {
    await save(dirty)
    return unchanged() && dirty.every(tab => !tab.document.dirty && !tab.document.failure)
  }
  if (dirty.length === 1) {
    const decision = await confirmDraftDeparture(dirty[0].document, () => choose(dirty), savePending)
    return decision.outcome === 'allow' && unchanged()
  }
  const choice = await choose(dirty)
  if (choice === 'cancel' || !unchanged()) return false
  if (choice === 'discard') return true
  return savePending()
}
