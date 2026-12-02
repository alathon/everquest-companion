// shared/quests/questProgressStore.ts — the Quests tab's stored progress: pure edits over
// `QuestProgressState` (types.ts). No Electron, no React: main sanitizes and applies on the way in,
// the renderer reads the same shape on the way out, so neither can disagree about what a tick is.
//
// ONE STATE PER CHARACTER + SERVER is main's business (src/main/questProgress.ts keys by the
// session's character id); every function here edits ONE state and returns a NEW object, so two
// characters can never share one by accident.
//
// A TICK IS NEVER SILENTLY DROPPED. Keys are graph node keys built from a wiki page's steps; a
// page edit can leave a tick whose key matches no step. It stays in the store and `orphanTicks`
// lists it, so the screen can offer "old steps" instead of losing the player's work.

import type { QuestProgressState } from './types'

/** Caps: a hand-edited or corrupted file cannot grow the store without bound. */
export const MAX_QUEST_TICKS = 5000
export const MAX_QUEST_LIST = 500
export const MAX_QUEST_KEY_LENGTH = 300

function cleanKey(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const k = v.trim()
  return k === '' || k.length > MAX_QUEST_KEY_LENGTH ? null : k
}

function cleanList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  for (const v of raw) {
    const k = cleanKey(v)
    if (k !== null && seen.size < MAX_QUEST_LIST) seen.add(k)
  }
  return [...seen]
}

function cleanTicks(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  let n = 0
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = cleanKey(k)
    if (key === null || typeof v !== 'boolean' || n >= MAX_QUEST_TICKS) continue
    out[key] = v
    n++
  }
  return out
}

/** Whatever the file held (or the renderer sent), as a valid state. Anything unusable reads as empty. */
export function sanitizeQuestProgress(raw: unknown): QuestProgressState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ticks: {}, plan: [], pins: [] }
  const r = raw as Record<string, unknown>
  return { ticks: cleanTicks(r.ticks), plan: cleanList(r.plan), pins: cleanList(r.pins) }
}

/**
 * Mark one step. `true` = done by hand, `false` = a log-detected mark taken back (the Sky tab's
 * take-back rule), `null` = clear the tick so the log's evidence speaks again.
 */
export function setTick(state: QuestProgressState, key: string, value: boolean | null): QuestProgressState {
  const k = cleanKey(key)
  if (k === null) return { ...state, ticks: { ...state.ticks } }
  if (value === null) {
    const { [k]: _gone, ...rest } = state.ticks
    return { ...state, ticks: rest }
  }
  if (!(k in state.ticks) && Object.keys(state.ticks).length >= MAX_QUEST_TICKS) return { ...state, ticks: { ...state.ticks } }
  return { ...state, ticks: { ...state.ticks, [k]: value } }
}

function toggled(list: readonly string[], page: string): string[] {
  const p = cleanKey(page)
  if (p === null) return [...list]
  if (list.includes(p)) return list.filter((x) => x !== p)
  return list.length >= MAX_QUEST_LIST ? [...list] : [...list, p]
}

/** Add a quest to the plan (at the end), or take it off when it is already there. */
export function togglePlan(state: QuestProgressState, page: string): QuestProgressState {
  return { ...state, plan: toggled(state.plan, page) }
}

/** Take a quest off the plan; a page that is not there changes nothing. */
export function removeFromPlan(state: QuestProgressState, page: string): QuestProgressState {
  return { ...state, plan: state.plan.filter((x) => x !== page) }
}

/** Pin a quest to the top of the list, or unpin it. */
export function togglePin(state: QuestProgressState, page: string): QuestProgressState {
  return { ...state, pins: toggled(state.pins, page) }
}

/** Ticks whose key no longer matches any step: kept in the store, listed for the "old steps" row. */
export function orphanTicks(state: QuestProgressState, knownKeys: ReadonlySet<string>): string[] {
  return Object.keys(state.ticks).filter((k) => !knownKeys.has(k))
}
