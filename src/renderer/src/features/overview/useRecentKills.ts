// useRecentKills — the `progression` module's named kill ring → the Overview feed's rows.
//
// WHY THE PROGRESSION MODULE AND NOT THE KILLS MODULE. The progression series is the one place
// a kill is joined to the experience it paid (the join is measured and lives in
// src/main/modules/progression.ts: the experience line PRECEDES its kill line, always, so the
// module pairs them at fold time). Nothing renderer-side could reconstruct that pairing from two
// separate module snapshots without re-deriving the whole rule, and a second implementation of a
// measured rule is exactly how two surfaces start disagreeing.
//
// A SECOND SUBSCRIBER, deliberately. `useOverviewLeveling` already subscribes to `progression`
// in this same view, so this is a second `useModule` on one module id — the one place in the app
// where that happens. It costs one extra hydration fetch and one extra run of the (pure) delta
// reducer per flush, over a snapshot three orders of magnitude under its caps. The alternative —
// widening `OverviewLevelingState` to carry a feed the leveling CARD does not render — would put
// two unrelated cards' data behind one derivation, which is the coupling the Overview tab's whole
// "each card owns its own hook" rule exists to prevent.
//
// NOT GATED ON HYDRATION, exactly like the recent-drops feed: kills are HISTORY. The module's
// ring is complete and correct during the startup replay, so a spinner over a list of real past
// kills would be a lie in the other direction.

import { useRef } from 'react'
import type { ProgressionKill, ProgressionSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { EMPTY_PROGRESSION } from '../leveling/progressionDelta'

/**
 * How many rows the feed renders. A GLANCE surface; the Leveling tab is the analysis. The main
 * ring is 50 deep (RECENT_KILL_CAP), so the cap here is a render bound, never the retention one.
 */
export const KILL_FEED_CAP = 25

/** The feed's rows, NEWEST FIRST. The ring serves oldest→newest, so the tail is reversed. */
export function recentKillRows(ring: readonly ProgressionKill[]): ProgressionKill[] {
  return ring.slice(-KILL_FEED_CAP).reverse()
}

/**
 * The feed's rows, rebuilt only when the RING moved. The progression snapshot is a new object on
 * every log second (its `lastTs` is the log's clock), and a fresh row array each second re-rendered
 * the whole feed for a ring that had not changed (efficiency review, 2026-12-03). A delta copies
 * the ring but keeps its row objects, and a kill always appends one, so the ring's length and its
 * newest row's identity are what move when a kill lands, and nothing else does.
 */
export function useRecentKills(): ProgressionKill[] {
  const ring = (useModule<ProgressionSnap>('progression') ?? EMPTY_PROGRESSION).recentKills
  const newest = ring.at(-1)
  const held = useRef<{ length: number; newest: ProgressionKill | undefined; rows: ProgressionKill[] } | null>(null)
  if (held.current?.length !== ring.length || held.current.newest !== newest) {
    held.current = { length: ring.length, newest, rows: recentKillRows(ring) }
  }
  return held.current.rows
}
