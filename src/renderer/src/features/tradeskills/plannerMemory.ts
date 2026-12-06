// tradeskills/plannerMemory.ts — what "Make an item" remembers, by the section's own rule
// (tradeskillMemory.ts): what you CHOSE outlives a restart, what you TYPED lasts the session.
//
//   restart (localStorage)    whether the planner is the open screen, and the plan: the item, the
//                             recipe picked for it, how many to gather for, and the made
//                             materials marked "get it instead"
//   session (sessionStorage)  the search text, and the way back through the recipes the recipe
//                             button beside a name in the plan opened (Planner.tsx); every other
//                             way into the planner starts it empty (`clearPlanTrail`)
//
// The parse and the transitions are shared/tradeskillPlanMemory.ts. A stored value degrades,
// never errors.

import { useCallback, useMemo, useState } from 'react'
import { parsePlanMemory, parsePlanTrail, type PlanMemory, type PlanTrailEntry } from '@shared/tradeskillPlanMemory'
import { useBoolPref, useRawPref } from '../combat/useCombatPrefs'

const PLAN_OPEN_KEY = 'eq.tradeskills.planOpen'
const PLAN_KEY = 'eq.tradeskills.plan'
const PLAN_SEARCH_KEY = 'eq.tradeskills.planSearch'
const PLAN_TRAIL_KEY = 'eq.tradeskills.planTrail'
const MAX_SEARCH = 80

/** Whether the planner is the section's open screen (over Home or a workbench). */
export function usePlannerOpen(): [boolean, (next: boolean) => void] {
  return useBoolPref(PLAN_OPEN_KEY, false)
}

/** Back put the section's screen back: the planner's open state and the plan, written before the hooks read them (`restoreBench`'s rule). */
export function restorePlanner(planOpen: boolean, plan: PlanMemory): void {
  try {
    localStorage.setItem(PLAN_OPEN_KEY, planOpen ? '1' : '0')
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan))
  } catch {
    // A window without storage forgets; the section opens as stored.
  }
}

/** The remembered plan, live across every reader in the window. */
export function usePlanMemory(): [PlanMemory, (next: PlanMemory) => void] {
  const [raw, setRaw] = useRawPref(PLAN_KEY)
  const plan = useMemo(() => parsePlanMemory(raw), [raw])
  const set = useCallback(
    (next: PlanMemory) => {
      setRaw(JSON.stringify(next))
    },
    [setRaw]
  )
  return [plan, set]
}

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

/** Writes a session value; null removes it. A window without storage forgets, and the screen still works. */
function writeSession(key: string, value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, value)
  } catch {
    // Nothing to do: the value lives in the component's state for this visit.
  }
}

/** The planner's search text: read on mount, written through on every change. */
export function usePlanSearch(): [string, (next: string) => void] {
  const [value, setValue] = useState<string>(() => (readSession(PLAN_SEARCH_KEY) ?? '').slice(0, MAX_SEARCH))
  const set = useCallback((next: string) => {
    const kept = next.slice(0, MAX_SEARCH)
    setValue(kept)
    writeSession(PLAN_SEARCH_KEY, kept)
  }, [])
  return [value, set]
}

/** The planner's way back (oldest first): read on mount, so a Back from a link out keeps it; written through. */
export function usePlanTrail(): [readonly PlanTrailEntry[], (next: readonly PlanTrailEntry[]) => void] {
  const [trail, setTrail] = useState<readonly PlanTrailEntry[]>(() => parsePlanTrail(readSession(PLAN_TRAIL_KEY)))
  const set = useCallback((next: readonly PlanTrailEntry[]) => {
    setTrail(next)
    writeSession(PLAN_TRAIL_KEY, next.length === 0 ? null : JSON.stringify(next))
  }, [])
  return [trail, set]
}

/** Forgets the planner's way back: the planner was left, or opened afresh from outside it. */
export function clearPlanTrail(): void {
  writeSession(PLAN_TRAIL_KEY, null)
}
