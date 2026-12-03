// quests/questMarkColors.ts — the legend's colours as the player picked them (plan D20: "a default
// legend they can alter"). Kept per install in localStorage like the app's other view choices (`eq.*`
// keys, lib/uiPrefs.ts); every graph node, list row and the legend read one store, so a pick shows
// everywhere at once. The palette, the defaults and the reading rules are shared/quests/questLegend.ts.

import { useSyncExternalStore } from 'react'
import { QUEST_MARK_COLORS_KEY, readMarkColors, writeMarkColors, type QuestMarkColors, type QuestMarkId } from '@shared/quests/questLegend'

function load(): QuestMarkColors {
  try {
    return readMarkColors(localStorage.getItem(QUEST_MARK_COLORS_KEY))
  } catch {
    return readMarkColors(null)
  }
}

let current: QuestMarkColors | null = null
const listeners = new Set<() => void>()

function save(next: QuestMarkColors): void {
  current = next
  try {
    const raw = writeMarkColors(next)
    if (raw === '') localStorage.removeItem(QUEST_MARK_COLORS_KEY)
    else localStorage.setItem(QUEST_MARK_COLORS_KEY, raw)
  } catch {
    // private mode / quota: the pick holds for this session
  }
  for (const l of listeners) l()
}

const snapshot = (): QuestMarkColors => (current ??= load())
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The legend's colours now; re-renders on a pick. */
export function useQuestMarkColors(): QuestMarkColors {
  return useSyncExternalStore(subscribe, snapshot)
}

/** Pick one mark's colour (a palette colour; anything else is dropped on the next read). */
export function setQuestMarkColor(id: QuestMarkId, hex: string): void {
  save({ ...snapshot(), [id]: hex })
}

/** Back to defaults. */
export function resetQuestMarkColors(): void {
  save(readMarkColors(null))
}
