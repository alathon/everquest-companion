// spells/spellSetStageStore.ts - THE STAGED SPELL SET CHANGES, ONE VALUE FOR THE WINDOW (fork #13).
//
// Owner, 2026-12-01 (design B and the Suggested pane's save): every edit on the Saved Set Workbench,
// and every "Save as new set" or "Overwrite" on the Suggested pane, stays in the app with Undo until
// Send. A pane unmounts when another is picked and the view unmounts on every app tab switch
// (AGENTS.md), so `useState` would lose the edits: they live here, per character file, in memory (a
// restart starts from the file again). The two panes share it, so a set saved from Suggested is on
// the workbench, and both show the same unsent bar.
//
// Also held here: the names learned for spell ids (picked from the palette, saved from a
// suggestion), the workbench's picked set and gem per file, the last send's answer, and the set the
// Suggested pane last saved (its "Saved as" field).
//
// The rules are src/shared/spellSetStage.ts. Relative imports and no MUI: node-tested in
// tests/spellSetStageStore.test.mts.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { SpellSetDraft } from '../../../../shared/spellSetsEdit'
import type { SpellSetFile } from '../../../../shared/spellSetsFile'
import { stageEdit, stageOf, stageRebase, stageUndo, stageUndoAll, type StagedSets } from '../../../../shared/spellSetStage'

/** The workbench's pick in one file: a set (by draft key) and a gem (0-based). */
export interface StagePick {
  key: string | null
  gem: number
}

export interface StageState {
  files: Readonly<Record<string, StagedSets>>
  /** Spell id to name, learned in the app; the file reply's names cover the rest. */
  names: Readonly<Record<string, string>>
  picks: Readonly<Record<string, StagePick>>
  /** The last send's (or restore's) answer per file. */
  said: Readonly<Record<string, string>>
  /** The key of the set the Suggested pane last saved per file. */
  savedAs: Readonly<Record<string, string>>
}

const EMPTY: StageState = { files: {}, names: {}, picks: {}, said: {}, savedAs: {} }
let state: StageState = EMPTY
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function put(next: StageState): void {
  if (next === state) return
  state = next
  for (const l of listeners) l()
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}

function withFile(file: SpellSetFile, staged: StagedSets): StageState {
  return state.files[file.file] === staged ? state : { ...state, files: { ...state.files, [file.file]: staged } }
}

/** The file's staged sets now, met with this read of it (stageRebase). */
function entryFor(file: SpellSetFile): StagedSets {
  return stageRebase(state.files[file.file], file)
}

/** A read of the file reached a pane: keep the staged sets in step with it. */
export function syncStagedFile(file: SpellSetFile): void {
  put(withFile(file, entryFor(file)))
}

/** One pure edit to the file's staged sets (`tag`: a run of edits that is one Undo step). */
export function editStaged(file: SpellSetFile, change: (sets: SpellSetDraft[]) => SpellSetDraft[], tag: string | null = null): void {
  put(withFile(file, stageEdit(entryFor(file), change, tag)))
}

export function undoStaged(file: SpellSetFile): void {
  put(withFile(file, stageUndo(entryFor(file))))
}

export function undoAllStaged(file: SpellSetFile): void {
  put(withFile(file, stageUndoAll(entryFor(file))))
}

/** After a good send or restore: nothing staged; the next read starts the file over. */
export function dropStaged(fileName: string): void {
  if (state.files[fileName] === undefined) return
  put({ ...state, files: without(state.files, fileName) })
}

export function learnSpellNames(names: Readonly<Record<string, string>>): void {
  const fresh = Object.keys(names).some((id) => state.names[id] !== names[id])
  if (fresh) put({ ...state, names: { ...state.names, ...names } })
}

export function pickStaged(fileName: string, pick: StagePick): void {
  const was = state.picks[fileName]
  if (was?.key === pick.key && was.gem === pick.gem) return
  put({ ...state, picks: { ...state.picks, [fileName]: pick } })
}

/** The last answer for a file; null clears it. */
export function sayStaged(fileName: string, text: string | null): void {
  put({ ...state, said: text === null ? without(state.said, fileName) : { ...state.said, [fileName]: text } })
}

export function markSavedAs(fileName: string, key: string): void {
  put({ ...state, savedAs: { ...state.savedAs, [fileName]: key } })
}

/** The state now, outside React (tests, handlers). */
export function stageNow(): StageState {
  return state
}

export function resetStageForTest(): void {
  state = EMPTY
}

export function useStageState(): StageState {
  return useSyncExternalStore(subscribe, () => state)
}

/**
 * A file's staged sets for a pane: kept in step with the read the pane holds, and the file's own
 * sets (nothing staged) until the store has an entry. Null with no file.
 */
export function useStagedFile(file: SpellSetFile | undefined): StagedSets | null {
  const held = useStageState().files
  useEffect(() => {
    if (file !== undefined) syncStagedFile(file)
  }, [file])
  const fallback = useMemo(() => (file === undefined ? null : stageOf(file)), [file])
  if (file === undefined) return null
  return held[file.file] ?? fallback
}
