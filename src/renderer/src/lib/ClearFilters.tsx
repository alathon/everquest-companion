// lib/ClearFilters.tsx — THE ONE "Clear filters" button (owner, 2026-12-05: tabs keep their searches
// and filters from the left menu too, "sure, as long as they have a clear or reset button so they
// don't have to manually do that"). Shown only while a filter of the tab differs from its default,
// and one click puts every one of them back (lib/viewHistory.ts `resetFilters`). The look is the
// Quests tab's own "Clear filters" (a small text button), which that tab and the World map keep.

import { type JSX, useSyncExternalStore } from 'react'
import { Button } from '@mui/material'
import type { View } from '../appViews'
import { isDirty, resetFilters, subscribeDirty } from './viewHistory'

export function ClearFilters({ view }: { view: View }): JSX.Element | null {
  const dirty = useSyncExternalStore(subscribeDirty, () => isDirty(view))
  if (!dirty) return null
  return (
    <Button size="small" onClick={() => resetFilters(view)} data-testid={`${view}-clear-filters`} sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
      Clear filters
    </Button>
  )
}
