// quests/useQuestPanel.ts — which side panel is open (an item, an NPC, a zone, a graph step), and
// the panel that comes back with the tab. Owner, 2026-12-03: an item panel's "Open in Tradeskills"
// takes the player to the Tradeskills tab, and its Back must find the quest AND the panel as they
// were. The route already comes back (useQuestTabState.ts); the panel is parked the Mobs tab's way
// (lib/navReturn.ts): parked whenever the view leaves the screen, taken only when a Back is what
// brought it back, so a visit by the nav row still opens with no panel. Every door out (Maps, Mobs,
// Loot, Tradeskills) gains it.
//
// A panel belongs to the page it was opened on: a move to another page closes it. The first route
// is the one the panel was taken for, so the mount does not close what Back restored.

import { useEffect, useRef, useState } from 'react'
import { takeReturn, parkReturn } from '../../lib/navReturn'
import { sameRoute, type QuestRoute } from './questHistory'
import type { QuestPanelTarget } from './QuestSidePanel'

const KINDS: ReadonlySet<string> = new Set(['item', 'npc', 'zone', 'node'])

function asPanel(raw: unknown): QuestPanelTarget | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, name } = raw as Record<string, unknown>
  return typeof kind === 'string' && KINDS.has(kind) && typeof name === 'string' ? { kind: kind as QuestPanelTarget['kind'], name } : null
}

export function useQuestPanel(route: QuestRoute): [QuestPanelTarget | null, (t: QuestPanelTarget | null) => void] {
  // Taken in the initializer, so the panel is there on the first paint (MobsView's useDrill).
  const [panel, setPanel] = useState<QuestPanelTarget | null>(() => asPanel(takeReturn('quests')))
  const last = useRef(panel)
  useEffect(() => {
    last.current = panel
  }, [panel])
  useEffect(() => () => parkReturn('quests', last.current), [])
  const shownOn = useRef(route)
  useEffect(() => {
    // the same page under a new trail (a link from another tab re-arriving on it) keeps its panel
    if (sameRoute(shownOn.current, route)) return
    shownOn.current = route
    setPanel(null)
  }, [route])
  return [panel, setPanel]
}
