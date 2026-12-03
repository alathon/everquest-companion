// collections/collectionsOpen.ts — an item's click in the Collections tab: the Loot drill-down, as an
// item name's click does on every older tab (audit 2026-12-03, new-tabs cross-links A15). A context so
// the cells several components deep need no threaded prop; with no opener (a test) a cell takes no click.

import { createContext, useContext, type KeyboardEvent } from 'react'

export const CollectionItemOpenContext = createContext<((item: string) => void) | null>(null)

/** The props that make a cell open its item, or none when the tab was given no opener. */
export function useItemOpenProps(item: string): { role?: 'button'; onClick?: () => void; onKeyDown?: (e: KeyboardEvent) => void } {
  const open = useContext(CollectionItemOpenContext)
  if (open === null) return {}
  return {
    role: 'button',
    onClick: () => open(item),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      open(item)
    }
  }
}
