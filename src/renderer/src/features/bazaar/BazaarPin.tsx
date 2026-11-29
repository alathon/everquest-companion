// BazaarPin — "Pin to Overview" on the Bazaar tab: the tab's current search, frozen into a new
// Overview widget (plan Phase 2). The button itself is the shared one (overview/PinToOverview).

import type { JSX } from 'react'
import type { BazaarSavedSearch } from '@shared/bazaarSavedSearch'
import { PinToOverview as Pin } from '../overview/PinToOverview'

export function PinToOverview({ search }: { search: () => BazaarSavedSearch }): JSX.Element {
  return <Pin type="bazaar" settings={search} hint="Add this search, with its filters, as a widget on Overview." testId="bazaar-pin-overview" />
}
