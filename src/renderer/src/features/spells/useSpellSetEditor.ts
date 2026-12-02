// spells/useSpellSetEditor.ts - one character file's staged sets, as the workbench, the Suggested
// pane's save and the send read them (fork #13, P2, beta). Every edit is a pure function of
// src/shared/spellSetsEdit.ts or spellSetStage.ts; the staged state itself is spellSetStageStore.ts,
// so it outlives a pane or tab switch and both panes share it (owner, 2026-12-01). Nothing reaches
// the game until the send (SpellSetSendDialog.tsx).

import { useCallback, useMemo } from 'react'
import { spellSetProblems, type SpellSetChange, type SpellSetDraft, type SpellSetProblem } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { stageOf, stagedChanges } from '@shared/spellSetStage'
import { editStaged, learnSpellNames, undoAllStaged, undoStaged, useStageState, useStagedFile } from './spellSetStageStore'

export interface SpellSetEditor {
  /** The file as read when the edits began: its stamp is what a send carries. */
  file: SpellSetFile
  sets: SpellSetDraft[]
  changes: SpellSetChange[]
  problems: SpellSetProblem[]
  /** Apply one pure edit; edits with one `tag` in a row are one Undo step. */
  edit: (change: (sets: SpellSetDraft[]) => SpellSetDraft[], tag?: string) => void
  /** A spell's name: learned in the app, else the file reply's, else its id. */
  nameOf: (id: number) => string
  learn: (names: Record<string, string>) => void
  undo: () => void
  undoAll: () => void
  canUndo: boolean
  /** The game changed the file on disk under staged changes: a send will be refused. */
  stale: boolean
}

export function useSpellSetEditor(file: SpellSetFile, replyNames: Readonly<Record<string, string>>): SpellSetEditor {
  const staged = useStagedFile(file)
  const learned = useStageState().names
  // useStagedFile answers null only with no file; the file is given here.
  const fallback = useMemo(() => stageOf(file), [file])
  const st = staged ?? fallback
  const base = st.base
  const edit = useCallback((change: (s: SpellSetDraft[]) => SpellSetDraft[], tag?: string) => editStaged(file, change, tag ?? null), [file])
  const nameOf = useCallback(
    (id: number): string => learned[String(id)] ?? replyNames[String(id)] ?? `spell #${String(id)}`,
    [learned, replyNames]
  )
  const changes = useMemo(() => stagedChanges(st), [st])
  const problems = useMemo(() => spellSetProblems(st.sets, base.sets.map((s) => s.name)), [st.sets, base.sets])
  return {
    file: base,
    sets: st.sets,
    changes,
    problems,
    edit,
    nameOf,
    learn: learnSpellNames,
    undo: () => undoStaged(file),
    undoAll: () => undoAllStaged(file),
    canUndo: st.past.length > 0,
    stale: st.newer !== undefined
  }
}
