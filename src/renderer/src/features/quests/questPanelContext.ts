// quests/questPanelContext.ts — which graph node the side panel is open on, for the graph to keep that
// node in view beside the panel (the tester, 2026-12-02: the fixed 380 px panel covered the node that
// opened it, and the reward column could not be scrolled clear of it).

import { createContext, useContext } from 'react'

export interface QuestPanelView {
  /** the node the panel is open on, or null */
  nodeKey: string | null
  /** the panel is open (any target): the graph pane leaves room for it */
  open: boolean
}

/** The side panel's width plus its right margin (QuestSidePanel.tsx), the room the pane leaves for it. */
export const QUEST_PANEL_ROOM = 392

export const QuestPanelContext = createContext<QuestPanelView>({ nodeKey: null, open: false })

export function useQuestPanelView(): QuestPanelView {
  return useContext(QuestPanelContext)
}
