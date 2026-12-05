// pets/PetsTab.tsx: the Pets tab's view check, in its own file for App.tsx's reason (the
// Collections tab does the same). Keyed by character: the storage and the pet check are one
// character's (owner, 2026-12-04: one character per server).

import { type JSX } from 'react'
import type { View } from '../../appViews'
import PetsView from './PetsView'

export function PetsTab({ view, viewKey, onOpenLoot }: { view: View; viewKey: string; onOpenLoot?: (item: string) => void }): JSX.Element | null {
  return view === 'pets' ? <PetsView key={viewKey} onOpenLoot={onOpenLoot} /> : null
}
