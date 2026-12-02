// quests/questProgressSeam.ts — THE ONE SEAM between the Quests tab's screens and the player's
// progress (plan, ticks, pins; stored per character + server in main) and the log's evidence
// (held items, hand-ins, standings). Everything below QuestsView takes both as props.
//
// PAGE IDS (plan D19): main stores quests by the wiki's page id so a renamed page keeps its plan,
// pins, ticks and start-over times. Everything above this seam speaks page titles; this file encodes
// every write and decodes what it shows (shared/quests/questProgressKeys.ts). Title-keyed progress
// from before ids is carried over ONCE per character, after both the progress and the quest data
// have loaded (`rekeyOnce`); entries whose page has no id stay as titles, the steady state.

import { useEffect, useMemo } from 'react'
import {
  decodeQuestProgress,
  legacyRekeyMap,
  pinToggles,
  planRemovals,
  questIdMaps,
  startOverPages,
  tickWrites,
  encodePage
} from '@shared/quests/questProgressKeys'
import { EMPTY_QUEST_PROGRESS, type QuestDetailIndex, type QuestEvidence, type QuestProgressState } from '@shared/quests/types'
import { useQuestEvidence } from './useQuestEvidence'
import { useQuestProgress, type UseQuestProgress } from './useQuestProgress'

export interface QuestTabProgress {
  /** empty until main answers for this character, and again right after a character switch */
  progress: QuestProgressState
  /** true until main answers: plan, pin and tick controls wait, the screen says it is loading */
  loading: boolean
  evidence: QuestEvidence
  /** add the quest page to the plan (explicit: never inverts while the state is unknown) */
  addToPlan: (page: string) => void
  /** take the quest page off the plan */
  removeFromPlan: (page: string) => void
  /** start a quest over: hand-ins before now stop counting for it, its ticks clear */
  startOver: (page: string) => void
  /** pin the quest page to the top of the list, or unpin it */
  togglePin: (page: string) => void
  /** tick a graph node by hand (true), take a detected mark back (false), or clear (null); keys are
   *  `<page>|<node key>` tick keys (questProgressStore.ts `nodeTickKeys`) */
  setTick: (keys: readonly string[], value: boolean | null) => void
}

/** What the seam needs of the quest data: the page ids, and whether they have loaded. */
export interface QuestSeamData {
  loading: boolean
  details: QuestDetailIndex
}

type Writers = Pick<QuestTabProgress, 'addToPlan' | 'removeFromPlan' | 'startOver' | 'togglePin' | 'setTick'>
type StoreWriters = Pick<UseQuestProgress, 'addToPlan' | 'removeFromPlan' | 'startOver' | 'togglePin' | 'setTicks'>

/** The title-speaking writers, each encoded to the stored form (and reaching legacy title entries). */
function seamWriters(p: StoreWriters, stored: QuestProgressState, pageToId: ReadonlyMap<string, number>): Writers {
  return {
    addToPlan: (page) => void p.addToPlan(encodePage(page, pageToId)),
    removeFromPlan: (page) => planRemovals(page, stored, pageToId).forEach((f) => void p.removeFromPlan(f)),
    startOver: (page) => startOverPages(page, stored, pageToId).forEach((f) => void p.startOver(f)),
    togglePin: (page) => pinToggles(page, stored, pageToId).forEach((f) => void p.togglePin(f)),
    setTick: (keys, value) => {
      const w = tickWrites(keys, stored, pageToId)
      void p.setTicks(w.set, value)
      if (w.clear.length) void p.setTicks(w.clear, null)
    }
  }
}

export function useQuestTabProgress(data: QuestSeamData): QuestTabProgress {
  const { state: stored, rekeyOnce, addToPlan, removeFromPlan, startOver, togglePin, setTicks } = useQuestProgress()
  const evidence = useQuestEvidence()
  const maps = useMemo(() => questIdMaps(data.details), [data.details])
  const ready = stored !== null && !data.loading
  useEffect(() => {
    // never while either is loading: an empty id table would carry nothing, or the wrong thing
    if (stored === null || data.loading) return
    void rekeyOnce(legacyRekeyMap(stored, maps.pageToId))
  }, [stored, data.loading, maps, rekeyOnce])
  return useMemo(
    () => ({
      progress: stored !== null && ready ? decodeQuestProgress(stored, maps.idToTitle) : EMPTY_QUEST_PROGRESS,
      loading: !ready,
      evidence,
      ...seamWriters({ addToPlan, removeFromPlan, startOver, togglePin, setTicks }, stored ?? EMPTY_QUEST_PROGRESS, maps.pageToId)
    }),
    [ready, stored, maps, evidence, addToPlan, removeFromPlan, startOver, togglePin, setTicks]
  )
}
