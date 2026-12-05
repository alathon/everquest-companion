// quests/questPanelContext.ts — which graph node the side panel is open on, for the graph to keep that
// node in view beside the panel (the tester, 2026-12-02: the fixed 380 px panel covered the node that
// opened it, and the reward column could not be scrolled clear of it).

import { createContext, useContext } from 'react'

export interface QuestPanelView {
  /** the node the panel is open on, or null */
  nodeKey: string | null
  /** the panel is open (any target) */
  open: boolean
  /** px the graph pane leaves on its right for the panel: its width and margin while docked on the right, else
   *  0 (docked below or full width, or a narrow window's bottom sheet: shared/dockPanel.ts `dockRoom`) */
  room: number
}

export const QuestPanelContext = createContext<QuestPanelView>({ nodeKey: null, open: false, room: 0 })

export function useQuestPanelView(): QuestPanelView {
  return useContext(QuestPanelContext)
}
