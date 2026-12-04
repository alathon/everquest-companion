// maps/world/worldPrefs.ts — the World map's remembered choices (shared/worldMap/viewPrefs.ts), one store
// in localStorage like the Quests tab's view prefs: a change redraws every reader at once.

import { useSyncExternalStore } from 'react'
import { WORLD_VIEW_KEY, readWorldViewPrefs, type WorldViewPrefs } from '@shared/worldMap/viewPrefs'

function load(): WorldViewPrefs {
  try {
    return readWorldViewPrefs(localStorage.getItem(WORLD_VIEW_KEY))
  } catch {
    return readWorldViewPrefs(null)
  }
}

let current: WorldViewPrefs | null = null
const listeners = new Set<() => void>()
const snapshot = (): WorldViewPrefs => (current ??= load())
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function setWorldPrefs(patch: Partial<WorldViewPrefs>): void {
  current = { ...snapshot(), ...patch }
  try {
    localStorage.setItem(WORLD_VIEW_KEY, JSON.stringify(current))
  } catch {
    // private mode / quota: the choice holds for this session
  }
  for (const l of listeners) l()
}

export function useWorldPrefs(): WorldViewPrefs {
  return useSyncExternalStore(subscribe, snapshot)
}
