// shared/quests/questViewPrefs.ts — the Quests tab's app-wide view choices: one value each for every
// quest page and the plan page, remembered across restarts (owner, relayed 2026-12-02, of Hide
// complete: once switched on it stays on for every quest page). Pure: the shape, the defaults and how
// it is read back; the store is features/quests/questViewPrefs.ts.

/** Where the choices are kept: a per-install view choice, like the app's other `eq.*` keys. */
export const QUEST_VIEW_PREFS_KEY = 'eq.quests.viewPrefs'

export interface QuestViewPrefs {
  /** finished steps leave the graph and the list (plan: "Hide complete"); off by default */
  hideComplete: boolean
}

export const DEFAULT_QUEST_VIEW_PREFS: QuestViewPrefs = { hideComplete: false }

/** What is stored, over the defaults; anything not a boolean is the default. */
export function readQuestViewPrefs(raw: string | null): QuestViewPrefs {
  if (raw === null || raw === '') return DEFAULT_QUEST_VIEW_PREFS
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return DEFAULT_QUEST_VIEW_PREFS
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return DEFAULT_QUEST_VIEW_PREFS
  const r = o as Record<string, unknown>
  return { hideComplete: typeof r.hideComplete === 'boolean' ? r.hideComplete : DEFAULT_QUEST_VIEW_PREFS.hideComplete }
}

/** What is stored: the whole small object. */
export const writeQuestViewPrefs = (p: QuestViewPrefs): string => JSON.stringify(p)
