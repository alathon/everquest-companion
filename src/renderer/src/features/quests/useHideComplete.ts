// quests/useHideComplete.ts — "Hide complete" over a graph (shared/quests/questHide.ts has the rules):
// the steps to hide now, the waiting list of steps finished while the switch is on, and ONE timer for
// the moment the waiting steps leave together. No animation (reduced motion needs none): a step just
// leaves when its wait is over.

import { useEffect, useMemo, useState } from 'react'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questHiddenNow, questHideable, questHideGraph, questHidePending, questHideSettleAt, type QuestHidePending } from '@shared/quests/questHide'

export interface HideComplete {
  /** the graph to draw: the full one, or the one without the hidden steps */
  shown: QuestGraph
  /** how many steps are hidden */
  hidden: number
}

const NO_PENDING: QuestHidePending = {}

interface Track {
  /** the hideable set the waiting list was last worked out against; null: the switch was off */
  seen: ReadonlySet<string> | null
  pending: QuestHidePending
}

export function useHideComplete(graph: QuestGraph, on: boolean): HideComplete {
  const hideable = useMemo(() => (on ? questHideable(graph) : null), [graph, on])
  const [track, setTrack] = useState<Track>({ seen: null, pending: NO_PENDING })
  const [now, setNow] = useState(0)
  // The waiting list follows the hideable set IN THE SAME RENDER (a render-phase update, React's
  // "adjust state when a prop changes"), so a step finished a moment ago is never drawn hidden for one
  // frame and then back. The first set after the switch turns on waits for nothing.
  let cur = track
  if (track.seen !== hideable) {
    cur = hideable === null ? { seen: null, pending: NO_PENDING } : { seen: hideable, pending: questHidePending(track.seen, hideable, track.pending, stamp()) }
    setTrack(cur)
  }
  // one timer: wake when the waiting steps are due to leave
  useEffect(() => {
    const settle = questHideSettleAt(cur.pending)
    if (settle === null) return
    const id = window.setTimeout(() => setNow(stamp()), Math.max(0, settle - stamp()) + 20)
    return () => window.clearTimeout(id)
  }, [cur.pending])
  return useMemo(() => {
    if (hideable === null) return { shown: graph, hidden: 0 }
    const hidden = questHiddenNow(hideable, cur.pending, Math.max(now, settledBefore(cur.pending)))
    return { shown: questHideGraph(graph, hidden), hidden: hidden.size }
  }, [graph, hideable, cur.pending, now])
}

/** The clock, read in one place. */
function stamp(): number {
  return Date.now()
}

/** With nothing waiting, any time hides everything hideable; with waiting steps, only the timer's own reading lets them go. */
function settledBefore(pending: QuestHidePending): number {
  return Object.keys(pending).length === 0 ? Number.MAX_SAFE_INTEGER : 0
}
