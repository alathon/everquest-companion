// quests/questProgressSeam.ts — THE ONE SEAM between the Quests tab's screens and the player's
// progress (plan, ticks, pins) and log evidence. Until the progress lane merges, a stand-in over
// localStorage with empty evidence; at the merge this body is swapped for the real hooks
// (`useQuestProgress`, `useQuestEvidence`) and nothing else in the tab changes. Everything below
// QuestsView takes progress and evidence as props.

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestEvidence, type QuestProgressState } from '@shared/quests/types'

export interface QuestTabProgress {
  progress: QuestProgressState
  evidence: QuestEvidence
  /** add the quest page to the plan, or take it out */
  togglePlan: (page: string) => void
  /** pin the quest page to the top of the list, or unpin it */
  togglePin: (page: string) => void
  /** tick a graph node by hand (true), take a detected mark back (false), or clear (null) */
  setTick: (key: string, value: boolean | null) => void
}

const KEY = 'eq.quests.progressSeam'

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function tickMap(v: unknown): Record<string, boolean> {
  if (v === null || typeof v !== 'object') return {}
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'))
}

function read(): QuestProgressState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw === null || typeof raw !== 'object') return EMPTY_QUEST_PROGRESS
    const r = raw as Record<string, unknown>
    return { ticks: tickMap(r.ticks), plan: strings(r.plan), pins: strings(r.pins) }
  } catch {
    return EMPTY_QUEST_PROGRESS
  }
}

let state: QuestProgressState | null = null
const listeners = new Set<() => void>()

function snapshot(): QuestProgressState {
  state ??= read()
  return state
}

function write(next: QuestProgressState): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable; the change still holds for this session.
  }
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

const toggled = (list: readonly string[], page: string): string[] => (list.includes(page) ? list.filter((p) => p !== page) : [...list, page])

export function useQuestTabProgress(): QuestTabProgress {
  const progress = useSyncExternalStore(subscribe, snapshot)
  const togglePlan = useCallback((page: string) => {
    const s = snapshot()
    write({ ...s, plan: toggled(s.plan, page) })
  }, [])
  const togglePin = useCallback((page: string) => {
    const s = snapshot()
    write({ ...s, pins: toggled(s.pins, page) })
  }, [])
  const setTick = useCallback((key: string, value: boolean | null) => {
    const s = snapshot()
    const ticks = Object.fromEntries(Object.entries(s.ticks).filter(([k]) => k !== key))
    write({ ...s, ticks: value === null ? ticks : { ...ticks, [key]: value } })
  }, [])
  return useMemo(
    () => ({ progress, evidence: EMPTY_QUEST_EVIDENCE, togglePlan, togglePin, setTick }),
    [progress, togglePlan, togglePin, setTick]
  )
}
