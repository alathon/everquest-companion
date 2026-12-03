// appLanding.ts - which tab the app opens on, and where it goes when it has nowhere of the player's
// to go (owner, relayed 2026-12-02: Overview stays hideable; with it hidden the app opens on the last
// page the player had open, else the first visible tab). The rules are shared/navHidden.ts
// (`landingView`, `frontDoor`); this file feeds them the remembered tab, the hidden list and the
// menu's rows in order.

import { NAV_HIDDEN_KEY, frontDoor, landingView, readHiddenTabs } from '@shared/navHidden'
import { NAV_TABS } from './components/NavDrawer'
import { DEFAULT_VIEW, loadStoredView, type View } from './appViews'

/** The hidden list as stored, read once (a blocked store is nothing hidden). */
function readHidden(): string[] {
  try {
    return readHiddenTabs(localStorage.getItem(NAV_HIDDEN_KEY))
  } catch {
    return []
  }
}

const rows = (): readonly { view: View; area?: readonly View[] }[] => NAV_TABS.flatMap((g) => g.rows)

/** The tab to open at launch: the remembered one, unless it is gone or hidden; else the front door. */
export function startView(): View {
  return landingView(loadStoredView(), rows(), readHidden(), DEFAULT_VIEW)
}

/** Overview, or the first visible tab when the player hid Overview. */
export function frontDoorView(): View {
  return frontDoor(rows(), readHidden(), DEFAULT_VIEW)
}
