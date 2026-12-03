// collections/CollectionsTab.tsx — the Collections tab's view check, in its own file for App.tsx's
// reason (the Skills and Tradeskills tabs do the same). Keyed by character: what is held is one
// character's (owner, 2026-12-02: one character per server, no item moves between servers).
// `onOpenLoot` is the app's item click (routing.openLoot): an item opens the Loot drill-down.

import { type JSX } from 'react'
import type { View } from '../../appViews'
import CollectionsView from './CollectionsView'

export function CollectionsTab({ view, viewKey, onOpenLoot }: { view: View; viewKey: string; onOpenLoot?: (item: string) => void }): JSX.Element | null {
  return view === 'collections' ? <CollectionsView key={viewKey} onOpenLoot={onOpenLoot} /> : null
}
