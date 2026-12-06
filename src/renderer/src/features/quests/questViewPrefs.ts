// quests/questViewPrefs.ts — the Quests tab's app-wide view choices (shared/quests/questViewPrefs.ts):
// one store in localStorage, so a switch flipped on one quest page holds on every quest page and the
// plan page, now and after a restart (owner, relayed 2026-12-02, of Hide complete).

import { useSyncExternalStore } from 'react'
import { QUEST_VIEW_PREFS_KEY, readQuestViewPrefs, writeQuestViewPrefs, type QuestDockKind, type QuestFactPanel, type QuestViewPrefs } from '../../../../shared/quests/questViewPrefs'
import type { DockLayout } from '@shared/dockPanel'
import type { EpicKeepPrefs } from '@shared/quests/questEpicKeepPrefs'

function load(): QuestViewPrefs {
  try {
    return readQuestViewPrefs(localStorage.getItem(QUEST_VIEW_PREFS_KEY))
  } catch {
    return readQuestViewPrefs(null)
  }
}

let current: QuestViewPrefs | null = null
const listeners = new Set<() => void>()

const snapshot = (): QuestViewPrefs => (current ??= load())
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Change some of the choices; every page that reads them redraws. */
export function setQuestViewPrefs(patch: Partial<QuestViewPrefs>): void {
  const next = { ...snapshot(), ...patch }
  current = next
  try {
    localStorage.setItem(QUEST_VIEW_PREFS_KEY, writeQuestViewPrefs(next))
  } catch {
    // private mode / quota: the choice holds for this session
  }
  for (const l of listeners) l()
}

export function useQuestViewPrefs(): QuestViewPrefs {
  return useSyncExternalStore(subscribe, snapshot)
}

/** The choices as they stand, for a reader outside a render (the item warning's plan graph). */
export const questViewPrefsNow = (): QuestViewPrefs => snapshot()

/** Open or fold one of the quest page's fact panels, for every quest page. */
export function setQuestPanelOpen(panel: QuestFactPanel, open: boolean): void {
  setQuestViewPrefs({ open: { ...snapshot().open, [panel]: open } })
}

/** Where the side panel sits and its size (the guide's, or the other panels'), for every quest page. */
export function setQuestDock(kind: QuestDockKind, layout: DockLayout): void {
  setQuestViewPrefs({ dock: { ...snapshot().dock, [kind]: layout } })
}

/** Replace the epic keep list's choice (on/off, epics and items taken off), app-wide. */
export function setEpicKeepPrefs(epicKeep: EpicKeepPrefs): void {
  setQuestViewPrefs({ epicKeep })
}
