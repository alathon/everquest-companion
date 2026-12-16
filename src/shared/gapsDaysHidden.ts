// gapsDaysHidden — what the Gaps tab's Days back (default 60, gapsAllCharacters.ts) keeps off the list, so the
// Shown line can say "N hidden: older than 60 days · Show" (owner, 2026-12-15: nothing is hidden without a way
// back). The rows are read from the snapshots before the cut (the log's, the derived list's, each other
// character's save); Show sets Days back just far enough to bring the counted ones back.

import { MAX_GAP_DAYS, seenByKey } from './gapsAllCharacters'
import { visibleGaps, type GapRow, type GapsSnap } from './gaps'
import { withoutPlayers, type PlayerNames } from './gapPlayers'
import type { GapView } from './gapPlayersHidden'

const DAY_MS = 86_400_000

/** Whether a row was last seen before the cut. A row with no time is never cut (gapsSince). */
const before = (r: GapRow, stamp: string): boolean => r.last !== '' && r.last < stamp

/**
 * The rows the day window alone left out: each uncut source's rows last seen before `stamp` that no row on the
 * list (`kept`) stands for, once each by domain and name (the newest sighting kept).
 */
export function outsideWindow(sources: readonly (GapsSnap | null | undefined)[], kept: readonly GapRow[], stamp: string): GapRow[] {
  const listed = new Set(kept.map(seenByKey))
  const out = new Map<string, GapRow>()
  for (const s of sources) {
    for (const r of s?.rows ?? []) {
      const key = seenByKey(r)
      if (!before(r, stamp) || listed.has(key)) continue
      const had = out.get(key)
      if (had === undefined || r.last > had.last) out.set(key, r)
    }
  }
  return [...out.values()]
}

/** The local day a `2026-10-21 22:20:17` stamp key falls on, at its start. */
function dayOf(stamp: string): number {
  const [y, m, d] = stamp.slice(0, 10).split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getTime()
}

/** The Days back that brings every one of `rows` back, counted from the start of `today`; clamped to 1..MAX_GAP_DAYS. */
export function daysToShow(rows: readonly GapRow[], today: Date): number {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const oldest = rows.reduce((min, r) => (r.last !== '' && r.last < min ? r.last : min), '9999')
  if (oldest === '9999') return 1
  return Math.min(MAX_GAP_DAYS, Math.max(1, Math.round((start - dayOf(oldest)) / DAY_MS)))
}

/** Of the rows Days back left out, the ones the list on screen would show: no marked player, the domain, search and zone. */
export function daysHiddenRows(older: readonly GapRow[], players: PlayerNames, view: GapView): GapRow[] {
  return visibleGaps(withoutPlayers(older, players), view.domain, view.query, view.zone)
}
