import type { SaveFailure, SaveRequest, SaveResult, SourceDocument, SourceEol } from '../../shared/workspace.ts'

type Separator = '\r\n' | '\r' | '\n'

interface TextChange {
  range: { startLineNumber: number; endLineNumber: number }
  text: string
}

interface SaveAttempt {
  request: SaveRequest
  text: string
  separators: readonly Separator[]
}

const eolNames = { '\r\n': 'CRLF', '\n': 'LF', '\r': 'CR' } as const

function preferredSeparator(separators: readonly Separator[]): Separator {
  const counts = new Map<Separator, number>()
  for (const separator of separators) counts.set(separator, (counts.get(separator) ?? 0) + 1)

  let preferred: Separator = '\r\n'
  let highestCount = 0
  for (const [separator, count] of counts) {
    if (count > highestCount) {
      preferred = separator
      highestCount = count
    }
  }
  return preferred
}

function describeEol(separators: readonly Separator[]): SourceEol {
  const first = separators[0]
  if (!first) return 'none'
  return separators.every((separator) => separator === first) ? eolNames[first] : 'mixed'
}

function separateAdjacentBreaks(text: string, separators: readonly Separator[]): readonly Separator[] {
  if (!text.includes('\n\n') || !separators.includes('\r') || !separators.includes('\n')) return separators

  let corrected: Separator[] | undefined
  let previousOffset = -2
  let index = 0
  for (const match of text.matchAll(/\n/g)) {
    const offset = match.index
    if (offset === previousOffset + 1 && separators[index - 1] === '\r' && separators[index] === '\n') {
      // A lone CR followed by LF would reopen as one CRLF break. Keep both lines and bytes.
      corrected ??= [...separators]
      corrected[index] = '\r\n'
    }
    previousOffset = offset
    index++
  }
  return corrected ?? separators
}

export class DocumentState {
  readonly id: string
  readonly encoding: SourceDocument['encoding']
  readonly bom: boolean
  readonly assumed: boolean
  text: string
  eol: SourceEol
  editVersion = 0
  failure: SaveFailure | undefined

  private revision: string
  private savedText: string
  private savedSeparators: readonly Separator[]
  private separators: readonly Separator[]
  private preferred: Separator
  private readonly history = new Map<number, readonly Separator[]>()
  private pendingSave: SaveAttempt | undefined

  constructor(id: string, source: SourceDocument) {
    this.id = id
    this.encoding = source.encoding
    this.bom = source.bom
    this.assumed = source.assumed
    this.revision = source.revision
    this.eol = source.eol
    this.text = source.text.replace(/\r\n|\r/g, '\n')
    this.separators = (source.text.match(/\r\n|\r|\n/g) ?? []) as Separator[]
    this.savedText = this.text
    this.savedSeparators = this.separators
    this.preferred = preferredSeparator(this.separators)
  }

  get dirty(): boolean {
    return this.text !== this.savedText || (this.separators !== this.savedSeparators &&
      !this.separators.every((separator, index) => separator === this.savedSeparators[index]))
  }

  get saving(): boolean {
    return this.pendingSave !== undefined
  }

  get rawText(): string {
    let index = 0
    return this.text.replace(/\n/g, () => this.separators[index++])
  }

  applyChanges(
    text: string,
    changes: readonly TextChange[],
    previousVersion: number,
    version: number,
    restoringHistory = false,
  ): void {
    // Monaco restores alternative version IDs even when it groups several edits into one undo.
    this.history.set(previousVersion, this.separators)
    const restored = restoringHistory ? this.history.get(version) : undefined
    let separators = restored ?? this.separators
    // Monaco delivers changes in descending offset order, relative to the previous model.
    if (!restored) {
      for (const { range, text: insertedText } of changes) {
        const start = range.startLineNumber - 1
        const removed = range.endLineNumber - range.startLineNumber
        const inserted = (insertedText.match(/\n/g) ?? []).length
        if (removed === inserted && separators.slice(start, start + removed).every((item) => item === this.preferred)) continue

        separators = separators.slice(0, start).concat(
          Array<Separator>(inserted).fill(this.preferred),
          separators.slice(start + removed),
        )
      }
      separators = separateAdjacentBreaks(text, separators)
    }

    if (this.separators !== separators) this.eol = describeEol(separators)
    this.separators = separators
    this.history.set(version, separators)
    this.text = text
    this.editVersion++
    if (!this.dirty) this.failure = undefined
  }

  beginSave(): SaveAttempt | undefined {
    if (this.saving || !this.dirty) return undefined
    const attempt = {
      request: { id: this.id, revision: this.revision, text: this.rawText },
      text: this.text,
      separators: this.separators,
    }
    this.pendingSave = attempt
    this.failure = undefined
    return attempt
  }

  finishSave(attempt: SaveAttempt, result: SaveResult): void {
    if (this.pendingSave !== attempt) return
    this.pendingSave = undefined
    if (!result.ok) {
      this.failure = result
      return
    }
    this.revision = result.revision
    this.savedText = attempt.text
    this.savedSeparators = attempt.separators
    this.preferred = preferredSeparator(attempt.separators)
    if (this.separators === attempt.separators) this.eol = result.eol
  }
}

export type DraftChoice = 'save' | 'discard' | 'cancel'

type Departure = { outcome: 'allow'; version: number } | { outcome: 'cancel' | 'edited-during-save' }

export async function confirmDraftDeparture(
  draft: DocumentState,
  choose: () => Promise<DraftChoice>,
  save: () => Promise<boolean>,
  requireChoice = false,
): Promise<Departure> {
  if (!requireChoice && !draft.dirty) return { outcome: 'allow', version: draft.editVersion }
  const choice = await choose()
  if (choice === 'cancel') return { outcome: 'cancel' }
  if (choice === 'save') {
    if (!await save()) return { outcome: 'cancel' }
    if (draft.dirty) return { outcome: 'edited-during-save' }
  }
  return { outcome: 'allow', version: draft.editVersion }
}
