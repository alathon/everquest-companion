// gapPlayersHidden — how many rows the Gaps tab's "Mark as player" alone keeps off the list on screen
// (owner, 2026-12-15: nothing is hidden without a way back). The domain, search and Zone I'm in still
// apply, so the count is of rows the player would otherwise see (gaps/MarkedPlayers.tsx draws it).

import { visibleGaps, type GapDomain, type GapRow } from './gaps'
import { markedPlayerRows, type PlayerNames } from './gapPlayers'

export interface GapView {
  domain: GapDomain
  query: string
  zone: string | null
}

/** The rows of `all` (before the marks are taken off) that only the marks keep off this view. */
export function markedHiddenCount(all: readonly GapRow[], players: PlayerNames, view: GapView): number {
  return visibleGaps(markedPlayerRows(all, players), view.domain, view.query, view.zone).length
}
