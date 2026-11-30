// spells/spellLinesPicks.ts - THE LINES TAB'S LEVEL, SHARED WITH THE SPELL SET OVERLAY'S FEED.
//
// The Spell set overlay (owner, 2026-11-29, fork #13) shows the Lines tab's suggested set for the
// tab's own classes and level, with no picker of its own. The classes are the Loadout pin, already
// stored; the level the player types on the tab lived in the tab's own state, so it moves here: one
// in-memory value for this window, read by the tab and by the overlay's feed (useSpellSetOverlayFeed.ts)
// whether the tab is open or not. `classesRev` counts the tab's class changes, so the feed re-reads
// the stored pin (useLoadoutClasses reads it once per mount). `undead` is the suggested set's Undead
// box (owner, 2026-11-30), shared the same way so the overlay's sets follow it; off by default and,
// like the typed level, not kept past a restart.

import { useSyncExternalStore } from 'react'

interface LinesPicks {
  /** the level typed on the tab; null follows the log's level */
  typed: number | null
  classesRev: number
  /** the suggested set's Undead box: undead-only spells compete for damage gems */
  undead: boolean
}

let picks: LinesPicks = { typed: null, classesRev: 0, undead: false }
const listeners = new Set<() => void>()

function emit(next: LinesPicks): void {
  picks = next
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function setLinesTypedLevel(typed: number | null): void {
  if (typed !== picks.typed) emit({ ...picks, typed })
}

export function setLinesUndead(undead: boolean): void {
  if (undead !== picks.undead) emit({ ...picks, undead })
}

/** The tab's classes changed: readers of the stored pin read it again. */
export function bumpLinesClasses(): void {
  emit({ ...picks, classesRev: picks.classesRev + 1 })
}

export function useLinesPicks(): LinesPicks {
  return useSyncExternalStore(subscribe, () => picks)
}
