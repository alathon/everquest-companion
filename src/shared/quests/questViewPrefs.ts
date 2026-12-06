// shared/quests/questViewPrefs.ts — the Quests tab's app-wide view choices: one value each for every
// quest page and the plan page, remembered across restarts (owner, relayed 2026-12-02, of Hide
// complete: once switched on it stays on for every quest page). Pure: the shape, the defaults and how
// it is read back; the store is features/quests/questViewPrefs.ts. The epic keep list's choice rides
// here too (owner, 2026-12-04: configurable, "show all and they can remove what they don't want";
// questEpicKeep.ts).

import { DOCK_DEFAULT, readDockLayout, type DockLayout } from '../dockPanel'
import { DEFAULT_EPIC_KEEP_PREFS, readEpicKeepPrefs, type EpicKeepPrefs } from './questEpicKeepPrefs'

/** Where the choices are kept: a per-install view choice, like the app's other `eq.*` keys. */
export const QUEST_VIEW_PREFS_KEY = 'eq.quests.viewPrefs'

/** The quest page's fact panels that fold (owner, relayed 2026-12-02: "the Factions, Related zones and
 *  NPCs panels should be collapsed by default; the user expands one if they want. Start here stays open"),
 *  and the Plan page's two folds, "Order matters" and the faction list (owner, relayed 2026-12-02: "there
 *  is a BARRAGE of information here, can we clean this up somehow?"), and the step panel's "Before that"
 *  and "The page says" (owner, 2026-12-03: "so much here it's hard to focus on what i need to do"), and a
 *  gated step's "How to raise" (owner, 2026-12-04: "maybe a drop down ... but again, we don't want to overwhelm
 *  them"), and the Plan page's epic keep list (2026-12-04). */
export type QuestFactPanel = 'factions' | 'zones' | 'npcs' | 'planOrder' | 'planFactions' | 'stepBefore' | 'stepPage' | 'stepRaise' | 'planEpics'

const PANELS: readonly QuestFactPanel[] = ['factions', 'zones', 'npcs', 'planOrder', 'planFactions', 'stepBefore', 'stepPage', 'stepRaise', 'planEpics']

/** The side panel's two layouts (shared/dockPanel.ts): the Wiki guide's, and every other target's (a step,
 *  an item, an NPC, a zone), so a guide read full width does not open the next step over the graph. */
export type QuestDockKind = 'guide' | 'detail'

export interface QuestViewPrefs {
  /** finished steps leave the graph and the list (plan: "Hide complete"); off by default */
  hideComplete: boolean
  /** "One step per source": a step yielding several items is one node (on), else one node per item (off, the default;
   *  owner 2026-12-06: "show it split, and have a toggle where someone can combine items from single npc/source");
   *  a display choice, never cleared with a search (lib/searchReset.ts) */
  combineYields: boolean
  /** each fold open (true) or folded; folded by default, one choice per fold for every quest / plan */
  open: Record<QuestFactPanel, boolean>
  /** the epic keep list: on by default, every epic kept; the player takes off what they don't want */
  epicKeep: EpicKeepPrefs
  /** where the side panel sits and its size, as the player left it (owner, 2026-12-05: "it should remember
   *  how they left it"); one for the guide, one for the other panels */
  dock: Record<QuestDockKind, DockLayout>
}

export const DEFAULT_QUEST_VIEW_PREFS: QuestViewPrefs = {
  hideComplete: false,
  combineYields: false,
  open: { factions: false, zones: false, npcs: false, planOrder: false, planFactions: false, stepBefore: false, stepPage: false, stepRaise: false, planEpics: false },
  epicKeep: DEFAULT_EPIC_KEEP_PREFS,
  dock: { guide: DOCK_DEFAULT, detail: DOCK_DEFAULT }
}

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
  const dock = typeof r.dock === 'object' && r.dock !== null ? (r.dock as Record<string, unknown>) : {}
  return {
    hideComplete: typeof r.hideComplete === 'boolean' ? r.hideComplete : DEFAULT_QUEST_VIEW_PREFS.hideComplete,
    combineYields: typeof r.combineYields === 'boolean' ? r.combineYields : DEFAULT_QUEST_VIEW_PREFS.combineYields,
    open: Object.fromEntries(PANELS.map((k) => [k, flag(k)])) as Record<QuestFactPanel, boolean>,
    epicKeep: readEpicKeepPrefs(r.epicKeep),
    dock: { guide: readDockLayout(dock.guide), detail: readDockLayout(dock.detail) }
  }
}

/** The choices with one panel opened or folded. */
export const withPanelOpen = (p: QuestViewPrefs, panel: QuestFactPanel, open: boolean): QuestViewPrefs => ({ ...p, open: { ...p.open, [panel]: open } })

/** What is stored: the whole small object. */
export const writeQuestViewPrefs = (p: QuestViewPrefs): string => JSON.stringify(p)
