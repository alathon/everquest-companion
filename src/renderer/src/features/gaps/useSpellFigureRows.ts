// useSpellFigureRows — Wiki Gaps' Spell figures rows (fork #13, owner 2026-11-30: "we need incorrect
// spell information to be in the wiki gaps tab also"; shared/gapSpellFigures.ts): the spell pages
// whose damage, healing or duration the install's own spell file states otherwise. Main works them
// out once per spell table load (src/main/gapSpellFigures.ts); this asks once per mounted list and
// keeps the last answer for the session, so the tab and the overlay's publisher share one.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { spellFigureGapRows, type SpellFigureGaps } from '@shared/gapSpellFigures'
import type { SpellTableReport } from '@shared/spellTableNotice'
import type { GapRow } from '@shared/gaps'

let last: SpellFigureGaps | null = null
let asking = false
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Asks main again (a mount, a folder picked since); one ask at a time. */
function ask(): void {
  if (asking) return
  asking = true
  window.eq
    .gapSpellFigures()
    .then((answer) => {
      last = answer
      for (const l of [...listeners]) l()
    })
    .catch(() => undefined)
    .finally(() => {
      asking = false
    })
}

const NO_ROWS: readonly GapRow[] = []

/** The answer as last read: the spell table's state, and the rows. */
export function useSpellFigures(): { report: SpellTableReport | null; rows: readonly GapRow[] } {
  const answer = useSyncExternalStore(subscribe, () => last)
  useEffect(ask, [])
  const rows = useMemo(() => (answer === null || answer.fixes.length === 0 ? NO_ROWS : spellFigureGapRows(answer.fixes)), [answer])
  return { report: answer?.report ?? null, rows }
}

export function useSpellFigureRows(): readonly GapRow[] {
  return useSpellFigures().rows
}
