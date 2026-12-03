// shared/quests/questViewPrefs.ts — the Quests tab's app-wide view choices: one value each for every
// quest page and the plan page, remembered across restarts (owner, relayed 2026-12-02, of Hide
// complete: once switched on it stays on for every quest page). Pure: the shape, the defaults and how
// it is read back; the store is features/quests/questViewPrefs.ts.

/** Where the choices are kept: a per-install view choice, like the app's other `eq.*` keys. */
export const QUEST_VIEW_PREFS_KEY = 'eq.quests.viewPrefs'

/** The quest page's fact panels that fold (owner, relayed 2026-12-02: "the Factions, Related zones and
 *  NPCs panels should be collapsed by default; the user expands one if they want. Start here stays open"). */
export type QuestFactPanel = 'factions' | 'zones' | 'npcs'

export interface QuestViewPrefs {
  /** finished steps leave the graph and the list (plan: "Hide complete"); off by default */
  hideComplete: boolean
  /** each fact panel open (true) or folded; folded by default, one choice per panel for every quest */
  open: Record<QuestFactPanel, boolean>
}

export const DEFAULT_QUEST_VIEW_PREFS: QuestViewPrefs = { hideComplete: false, open: { factions: false, zones: false, npcs: false } }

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
  const open = typeof r.open === 'object' && r.open !== null ? (r.open as Record<string, unknown>) : {}
  const flag = (k: QuestFactPanel): boolean => (typeof open[k] === 'boolean' ? open[k] : DEFAULT_QUEST_VIEW_PREFS.open[k])
  return {
    hideComplete: typeof r.hideComplete === 'boolean' ? r.hideComplete : DEFAULT_QUEST_VIEW_PREFS.hideComplete,
    open: { factions: flag('factions'), zones: flag('zones'), npcs: flag('npcs') }
  }
}

/** The choices with one panel opened or folded. */
export const withPanelOpen = (p: QuestViewPrefs, panel: QuestFactPanel, open: boolean): QuestViewPrefs => ({ ...p, open: { ...p.open, [panel]: open } })

/** What is stored: the whole small object. */
export const writeQuestViewPrefs = (p: QuestViewPrefs): string => JSON.stringify(p)
