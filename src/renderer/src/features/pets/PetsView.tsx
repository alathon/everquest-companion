// pets/PetsView.tsx: the Pets tab, headed "Pet Den" (owner, 2026-12-04): your pets and what they
// wear, the best gear for them from your own storage, everything in storage they can wear, and
// the pet wishlist. One search box and slot filter serve the storage table and the wishlist.
// Plan: docs/community/plans/2026-12-04-pets-tab.md. Fork issue #18.

import { useMemo, type JSX } from 'react'
import { Box, CircularProgress, Link, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { EQUIP_SLOTS, type EquipSlot } from '@shared/planner/types'
import { wikiPageUrl } from '@shared/wiki'
import type { AppRouting } from '../../appRouting'
import { CellLink } from '../../lib/CellLink'
import { OriginBack } from '../../lib/OriginBack'
import { useFilterState } from '../../lib/useViewHistory'
import { SearchField } from '../../lib/SearchField'
import { PetsNavContext, type PetsFilter, type PetsNav } from './petsBits'
import { PetsYour } from './PetsYour'
import { PetsPlan } from './PetsPlan'
import { PetsStorage } from './PetsStorage'
import { PetsWish } from './PetsWish'
import { PetsFacts } from './PetsFacts'
import { PetExaltations } from './PetExaltations'
import { PetsOpenExaltContext } from './PetExaltationsProcs'
import { useRawPref } from '../combat/useCombatPrefs'
import { usePets } from './usePets'
import { ClearFilters } from '../../lib/ClearFilters'

/** The tab's doors out: pet buffs, the pet's damage on Combat, the Pet Guide. */
function OutLinks({ nav }: { nav: PetsNav }): JSX.Element {
  const guide = wikiPageUrl('Pet Guide')
  return (
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'baseline', ml: 'auto', fontSize: 12 }} data-testid="pets-out-links">
      {nav.openView && <CellLink text="Pet buffs" onOpen={() => nav.openView?.('buffs')} />}
      {nav.openView && <CellLink text="Pet damage" onOpen={() => nav.openView?.('combat')} />}
      {guide && (
        <Link href={guide} target="_blank" rel="noreferrer" underline="hover" sx={{ fontSize: 12 }}>
          Pet Guide (wiki)
        </Link>
      )}
    </Stack>
  )
}

function SearchBar({ f, setF }: { f: PetsFilter; setF: (f: PetsFilter) => void }): JSX.Element {
  return (
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }} data-testid="pets-search-bar">
      <SearchField
        query={f.query}
        onChange={(query) => setF({ ...f, query })}
        placeholder="Search storage and wishlist: name, slot, stat (haste, str)"
        testid="pets-search"
        clearTestid="pets-search-clear"
        ariaLabel="Search the pet's storage and wishlist"
        clearLabel="Clear the search"
        sx={{ width: 380 }}
      />
      <TextField select size="small" label="Slot" value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value as EquipSlot | 'ALL' })} sx={{ minWidth: 130 }} slotProps={{ htmlInput: { 'data-testid': 'pets-slot' } }}>
        <MenuItem value="ALL">All slots</MenuItem>
        {EQUIP_SLOTS.map((s) => (
          <MenuItem key={s} value={s}>{s}</MenuItem>
        ))}
      </TextField>
      <ClearFilters view="pets" />
    </Stack>
  )
}

type Section = 'gear' | 'facts' | 'exalt'
const SECTIONS: readonly [Section, string][] = [['gear', 'Gear'], ['facts', 'Pet facts'], ['exalt', 'Exaltations']]

/** The section in view, remembered; anything unknown reads as Gear. */
function useSection(): [Section, (s: Section) => void] {
  const [raw, setRaw] = useRawPref('eq.pets.section')
  const s: Section = raw === 'facts' || raw === 'exalt' ? raw : 'gear'
  return [s, (v) => setRaw(v)]
}

export default function PetsView({ routing }: { routing?: AppRouting }): JSX.Element {
  const d = usePets()
  const [section, setSection] = useSection()
  // The search and the slot ride the history entry a link leaves (lib/viewHistory.ts).
  const [filter, setFilter] = useFilterState<PetsFilter>('pets', 'filter', { query: '', slot: 'ALL' })
  const nav = useMemo<PetsNav>(
    () => (routing ? { openLoot: routing.openLoot, openView: routing.openViewBack, openMob: routing.openMob, openZone: routing.openMapZone } : {}),
    [routing]
  )
  return (
    <PetsNavContext.Provider value={nav}>
      <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pets-view">
        <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap' }}>
          {/* Reached by a link (Combat's PET row, Buffs, a spell set): Back returns there. */}
          {routing !== undefined && <OriginBack nav={routing.nav} testId="pets-origin-back" />}
          <Typography variant="h6">Pet Den</Typography>
          <Typography variant="caption" color="text.secondary">
            {`Gear your pet from ${d.character ? `${d.character}'s` : 'your'} own storage: worn, bags, bank, shared bank, key rings.`}
          </Typography>
          {!d.ready && <CircularProgress size={14} />}
          <OutLinks nav={nav} />
        </Stack>
        <Tabs value={section} onChange={(_, v: Section) => setSection(v)} sx={{ minHeight: 36, borderBottom: 1, borderColor: 'divider' }}>
          {SECTIONS.map(([id, label]) => (
            <Tab key={id} value={id} label={label} data-testid={`pets-section-${id}`} sx={{ minHeight: 36, py: 0.5 }} />
          ))}
        </Tabs>
        {section === 'gear' && (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: 2, alignItems: 'start' }}>
              <PetsYour d={d} />
              {/* Best gear's proc swap list links to the Exaltations section. */}
              <PetsOpenExaltContext.Provider value={() => setSection('exalt')}>
                <PetsPlan d={d} />
              </PetsOpenExaltContext.Provider>
            </Box>
            <SearchBar f={filter} setF={setFilter} />
            <PetsStorage d={d} filter={filter} />
            <PetsWish d={d} filter={filter} />
          </>
        )}
        {section === 'facts' && <PetsFacts d={d} />}
        {section === 'exalt' && <PetExaltations d={d} onOpenGear={() => setSection('gear')} />}
      </Box>
    </PetsNavContext.Provider>
  )
}
