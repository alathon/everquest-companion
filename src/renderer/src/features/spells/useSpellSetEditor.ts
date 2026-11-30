// spells/useSpellSetEditor.ts - the spell set editor's working copy of one character file (fork #13,
// P2, beta). Every edit is a pure function of src/shared/spellSetsEdit.ts; this holds the list, the
// file's sets and stamp as loaded, and the spell names the editor has learned (picked or suggested).
// Nothing reaches the game until the send (SpellSetSendDialog.tsx).

import { useCallback, useMemo, useState } from 'react'
import { diffWorkingCopy, draftsOf, spellSetProblems, type SpellSetChange, type SpellSetDraft, type SpellSetProblem } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'

export interface SpellSetEditor {
  file: SpellSetFile
  sets: SpellSetDraft[]
  changes: SpellSetChange[]
  problems: SpellSetProblem[]
  /** Apply one pure edit to the list. */
  edit: (change: (sets: SpellSetDraft[]) => SpellSetDraft[]) => void
  /** A spell's name: learned here, else the file reply's, else its id. */
  nameOf: (id: number) => string
  learn: (names: Record<string, string>) => void
}

export function useSpellSetEditor(file: SpellSetFile, replyNames: Readonly<Record<string, string>>): SpellSetEditor {
  const [sets, setSets] = useState<SpellSetDraft[]>(() => draftsOf(file.sets))
  const [learned, setLearned] = useState<Record<string, string>>({})
  const edit = useCallback((change: (s: SpellSetDraft[]) => SpellSetDraft[]) => setSets((s) => change(s)), [])
  const learn = useCallback((names: Record<string, string>) => setLearned((held) => ({ ...held, ...names })), [])
  const nameOf = useCallback(
    (id: number): string => learned[String(id)] ?? replyNames[String(id)] ?? `spell #${String(id)}`,
    [learned, replyNames]
  )
  const changes = useMemo(() => diffWorkingCopy(file.sets, sets), [file.sets, sets])
  const problems = useMemo(() => spellSetProblems(sets, file.sets.map((s) => s.name)), [sets, file.sets])
  return { file, sets, changes, problems, edit, nameOf, learn }
}
