// questProgress.ts — the Quests tab's stored progress, per character + server (plan Q3 / F3.1).
//
// A SPLIT-OUT ACCESSOR, the storePlans.ts / storeItemOverrides.ts arrangement: `store.ts` sits at its
// line ceiling, `setProgress` stays the one write path into `byCharacter` (the durable write every
// store uses), and `ProgressState.questProgress` is an ADDITIVE optional key, so no schema bump.
// The character key is the caller's `activeCharId()` (session.ts: name + server), which is what
// every other per-character store here keys by.
//
// The rules (what a tick is, the caps, orphans) are the pure shared/quests/questProgressStore.ts.

import { sanitizeQuestProgress } from '../shared/quests/questProgressStore'
import type { QuestProgressState } from '../shared/quests/types'
import { getProgress, setProgress } from './store'

/** This character's Quests progress (empty when it has none, or the stored value is unusable). */
export function getQuestProgress(charId: string): QuestProgressState {
  return sanitizeQuestProgress(getProgress(charId).questProgress)
}

/** Apply one pure edit to this character's progress and store it. Returns what was stored. */
export function updateQuestProgress(
  charId: string,
  edit: (s: QuestProgressState) => QuestProgressState
): QuestProgressState {
  const p = getProgress(charId)
  const next = sanitizeQuestProgress(edit(sanitizeQuestProgress(p.questProgress)))
  setProgress(charId, { ...p, questProgress: next })
  return next
}
