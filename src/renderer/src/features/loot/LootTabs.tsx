// loot/LootTabs.tsx — the Loot tab's sections, "Ledger | Currencies | Motes" (owner, 2026-12-06: "we add currencies tab to
// the loot"). Ledger is LootView, unchanged; Currencies is CurrenciesView; Motes is the mote and fragment calculator
// (motes/MotesView.tsx, Malkil via the owner, 2026-12-16), which an item's page opens too (lootSection.ts).
// The leveling/LevelingTabs.tsx shape: the section rides the history entry a link leaves, else the session's last.
// A deep link to an item opens Ledger, and so does a currency's "Open in Loot" (its item page, the ledger's pane takeover).
//
// WHY TWO SECTIONS AND NOT A CHIP ON THE LEDGER (owner, 2026-12-06: "maybe currencies ends up just being a chip ...
// so that it all remains in 1 spot"): the ledger's table is loot EVENTS (when, item, which mob, which zone), windowed
// at a fixed row height, cut by the timeslice and counted by "Count from". A currency row is a count, where it came
// from and when; none of the ledger's columns would mean anything on it, and a mote's "Unknown" would read as a
// missing loot line. So the section stays, with the ledger's own search box, icons, hover and click.

import { useState, type JSX } from 'react'
import { Box, Stack, Tab } from '@mui/material'
import { SectionTabs } from '../../components/SectionTabs'
import LootView, { type LootViewProps } from './LootView'
import CurrenciesView from './CurrenciesView'
import { lastLootSection, setLastLootSection, useMotesAsks, type LootSection } from './lootSection'
import MotesView from './motes/MotesView'
import { useHistoryState } from '../../lib/useViewHistory'

/** The item the Ledger opens on arrival: the router's deep link, or a currency's "Open in Loot". `n` is the one nonce
 *  LootView keys its focus on, bumped by either. */
interface Focus {
  item: string | null
  n: number
}

export default function LootTabs(props: LootViewProps): JSX.Element {
  const nonce = props.focusNonce ?? 0
  const [section, setSection] = useHistoryState<LootSection>('loot', 'section', () => ((props.focusItem ?? null) !== null ? 'ledger' : lastLootSection()))
  const asks = useMotesAsks()
  const [seenAsks, setSeenAsks] = useState(asks)
  if (asks !== seenAsks) {
    setSeenAsks(asks)
    setSection('motes')
  }
  const [seenNonce, setSeenNonce] = useState(nonce)
  const [focus, setFocus] = useState<Focus>(() => ({ item: props.focusItem ?? null, n: nonce }))
  if (nonce !== seenNonce) {
    setSeenNonce(nonce)
    setFocus((f) => ({ item: props.focusItem ?? null, n: f.n + 1 }))
    setLastLootSection('ledger')
    if (section !== 'ledger') setSection('ledger')
  }
  const openInLedger = (item: string): void => {
    setFocus((f) => ({ item, n: f.n + 1 }))
    setLastLootSection('ledger')
    setSection('ledger')
  }
  const consumed = (): void => {
    setFocus((f) => ({ ...f, item: null }))
    props.onFocusConsumed?.()
  }
  return (
    <Stack spacing={1.5} sx={{ minWidth: 0, height: '100%', minHeight: 0 }}>
      <SectionTabs
        value={section}
        onChange={(_e, v: LootSection) => {
          setLastLootSection(v)
          setSection(v)
        }}
      >
        <Tab value="ledger" label="Ledger" data-testid="loot-tab-ledger" />
        <Tab value="currencies" label="Currencies" data-testid="loot-tab-currencies" />
        <Tab value="motes" label="Motes" data-testid="loot-tab-motes" />
      </SectionTabs>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {section === 'currencies' && <CurrenciesView onOpenLoot={openInLedger} />}
        {section === 'motes' && <MotesView onOpenLoot={openInLedger} />}
        {section === 'ledger' && <LootView {...props} focusItem={focus.item} focusNonce={focus.n} onFocusConsumed={consumed} />}
      </Box>
    </Stack>
  )
}
