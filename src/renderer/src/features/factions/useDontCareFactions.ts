// factions/useDontCareFactions.ts — THE ONE DOOR to the factions the player has marked DON'T CARE
// (factionCare.ts says what the mark is for), keyed by `factionNameKey` so the dump's spelling and
// the quest pages' agree. Every reader goes through here: the Factions tab (its controller feeds the
// rows, receipts, the "No loss I care about" filter and its count), the Quests tab (QuestFactionCare,
// questMarksUi, the plan page) and the Quests overlay (QuestOverlayPublisher).
//
// PER CHARACTER + SERVER since 2026-12-02 (owner: "ignores per character"). The storage, the one-time
// carry-over of the old per-machine set and the no-character rule are dontCareStore.ts; this file is
// the window's one store and its React face. A character switch (the title-bar picker) swaps the set
// live for every reader.

import { useSyncExternalStore } from 'react'
import { createDontCareStore } from './dontCareStore'

const store = createDontCareStore(
  () => localStorage,
  () => window.eq
)

export interface DontCareFactions {
  /** the marked factions' join keys; stable identity until a toggle or a switch, so a sound memo dependency */
  keys: ReadonlySet<string>
  toggle: (key: string) => void
}

export function useDontCareFactions(): DontCareFactions {
  const keys = useSyncExternalStore(store.subscribe, store.snapshot)
  return { keys, toggle: store.toggle }
}
