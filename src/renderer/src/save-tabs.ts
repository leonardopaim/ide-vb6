import type { EditingWorkspaceApi, SaveFailure, SaveResult } from '../../shared/workspace.ts'
import type { OpenTab } from './tab-session.ts'

export type SaveTabResult =
  | { key: string; status: 'saved' | 'changed' }
  | { key: string; status: 'failed'; error: SaveFailure }

export async function saveTabs(
  tabs: readonly OpenTab[],
  saveSource: EditingWorkspaceApi['saveSource'],
): Promise<SaveTabResult[]> {
  const seen = new Set<string>()
  const attempts = []
  // Capture every revision and document instance before the first IPC call.
  for (const { key, document } of tabs) {
    if (seen.has(key)) continue
    seen.add(key)
    const attempt = document.beginSave()
    if (attempt) attempts.push({ key, document, attempt })
  }

  const finished = []
  for (const { key, document, attempt } of attempts) {
    let result: SaveResult
    try {
      result = await saveSource(attempt.request)
    } catch (error) {
      const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
      result = {
        ok: false,
        code: 'io',
        message: message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') ||
          'Falha inesperada ao acessar o arquivo.',
      }
    }
    document.finishSave(attempt, result)
    finished.push({ key, document, result })
  }

  // A document can become dirty again while a later write is in progress.
  return finished.map(({ key, document, result }) => result.ok
    ? { key, status: document.dirty ? 'changed' : 'saved' }
    : { key, status: 'failed', error: result })
}
