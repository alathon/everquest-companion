// BazaarControls — the Bazaar tab's toolbar: search, direction, which items to show (all, the wish
// list or the watchlist), Popular with its price floor, the Tradeskill picker and the Quest search,
// how far back prices count, All tiers as one with its Price at slider, Ignore outliers, whether
// items the wiki marks No Drop or No Trade show at all, and the offers list with its CSV export.

import { type JSX, type ReactNode, useState } from 'react'
import { ClearFilters } from '../../lib/ClearFilters'
import { Autocomplete, Box, Button, FormControlLabel, MenuItem, Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material'
import type { BazaarDir } from '@shared/bazaar'
import { TRADESKILLS, tradeskillOf } from '@shared/tradeskills'
import { useTradeskillLink } from '../../lib/tradeskillLink'
import {
  BAZAAR_SHOW_LABEL as SHOW_LABEL,
  MIN_PRICES,
  SINCE_DAYS,
  type BazaarSearchFields,
  type BazaarShow
} from '@shared/bazaarSavedSearch'

// The fields, the price floors and the day windows live in shared/bazaarSavedSearch.ts, so a
// saved search (an Overview widget) stores exactly what this toolbar sets.
export { DEFAULT_PRICE_TIER, MIN_PRICES, SINCE_DAYS, type BazaarShow } from '@shared/bazaarSavedSearch'

export interface BazaarControlState extends BazaarSearchFields {
  popular: boolean
  /** Show every offer as said, in a list, instead of only the per-item summary. */
  offers: boolean
}

interface Props {
  state: BazaarControlState
  set: (patch: Partial<BazaarControlState>) => void
}

/** The Quest box's choices, asked for when it opens (`QuestOptions`). */
export type QuestOptions = () => readonly string[]

const NO_QUESTS: readonly string[] = []

/** Beside the Tradeskill picker once it names one: that tradeskill's workbench in the Tradeskills section. */
function WorkbenchButton({ picked }: { picked: string }): JSX.Element | null {
  const open = useTradeskillLink()
  const tradeskill = tradeskillOf(picked === '' ? undefined : picked)
  if (open === null || tradeskill === undefined) return null
  return (
    <Button
      size="small"
      onClick={() => {
        open({ tradeskill })
      }}
      data-testid="bazaar-open-workbench"
    >
      {tradeskill} recipes
    </Button>
  )
}

/** What the item is for: the Tradeskill picker and the Quest search, off the wiki's recipes and quests. */
function PurposeControls({ state, set, quests }: Props & { quests: QuestOptions }): JSX.Element {
  // THE CHOICES ARE ASKED FOR WHEN THE BOX OPENS (the 2026-11-06 renderer pass): they are every
  // quest the wiki names for ~2k items, re-derived whenever a marks batch landed, and the list was
  // built on every render of the tab for a dropdown that is closed almost all of the time.
  const [open, setOpen] = useState(false)
  return (
    <>
      <TextField
        select
        size="small"
        label="Tradeskill"
        value={state.tradeskill}
        onChange={(ev) => set({ tradeskill: ev.target.value })}
        sx={{ minWidth: 150 }}
        slotProps={{ htmlInput: { 'data-testid': 'bazaar-tradeskill' } }}
      >
        <MenuItem value="">Any</MenuItem>
        {TRADESKILLS.map((t) => (
          <MenuItem key={t} value={t}>
            {t}
          </MenuItem>
        ))}
      </TextField>
      <WorkbenchButton picked={state.tradeskill} />
      <Autocomplete
        freeSolo
        size="small"
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        options={open ? quests() : NO_QUESTS}
        inputValue={state.quest}
        onInputChange={(_e, v) => set({ quest: v })}
        sx={{ minWidth: 220 }}
        renderInput={(params) => <TextField {...params} label="Quest" placeholder="Part of a quest name" slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'data-testid': 'bazaar-quest' } }} />}
      />
    </>
  )
}

/** Which items: search, direction, the Show picker, Popular and its price floor, and what the item is for. */
function FilterControls({ state, set, quests }: Props & { quests: QuestOptions }): JSX.Element {
  return (
    <>
      <TextField
        size="small"
        placeholder="Search items"
        value={state.text}
        onChange={(ev) => set({ text: ev.target.value })}
        slotProps={{ htmlInput: { 'data-testid': 'bazaar-search' } }}
      />
      <ToggleButtonGroup size="small" exclusive value={state.dir} onChange={(_e, v: BazaarDir | 'all' | null) => v !== null && set({ dir: v })}>
        <ToggleButton value="all">All</ToggleButton>
        <ToggleButton value="sell">Selling</ToggleButton>
        <ToggleButton value="buy">Buying</ToggleButton>
        <ToggleButton value="trade">Trading</ToggleButton>
      </ToggleButtonGroup>
      <TextField
        select
        size="small"
        label="Show"
        value={state.show}
        onChange={(ev) => set({ show: ev.target.value as BazaarShow })}
        sx={{ minWidth: 170 }}
        slotProps={{ htmlInput: { 'data-testid': 'bazaar-show' } }}
      >
        {(Object.keys(SHOW_LABEL) as BazaarShow[]).map((k) => (
          <MenuItem key={k} value={k}>
            {SHOW_LABEL[k]}
          </MenuItem>
        ))}
      </TextField>
      {/* on/off filters are switches, as everywhere (the visual review, 2026-12-12) */}
      <FormControlLabel
        control={<Switch size="small" checked={state.popular} onChange={(_e, on) => set({ popular: on })} data-testid="bazaar-popular" />}
        label="Popular"
        title="Rank by platinum changing hands over the last 30 days: price times offers"
      />
      <TextField
        select
        size="small"
        label="Price"
        value={state.minPrice}
        onChange={(ev) => set({ minPrice: Number(ev.target.value) })}
        sx={{ minWidth: 140 }}
        slotProps={{ htmlInput: { 'data-testid': 'bazaar-min-price' } }}
      >
        {MIN_PRICES.map((m) => (
          <MenuItem key={m.pp} value={m.pp}>
            {m.label}
          </MenuItem>
        ))}
      </TextField>
      <PurposeControls state={state} set={set} quests={quests} />
    </>
  )
}

/** How far back, and how prices are read: the days window, All tiers as one with its Price at slider, and Ignore outliers. */
function WindowControls({ state, set }: Props): JSX.Element {
  return (
    <>
      <TextField
        select
        size="small"
        label="Days"
        value={state.sinceDays}
        onChange={(ev) => set({ sinceDays: Number(ev.target.value) })}
        sx={{ minWidth: 140 }}
        slotProps={{ htmlInput: { 'data-testid': 'bazaar-since-days' } }}
      >
        {SINCE_DAYS.map((d) => (
          <MenuItem key={d.days} value={d.days}>
            {d.label}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel
        control={<Switch size="small" checked={state.combineTiers} onChange={(_e, on) => set({ combineTiers: on })} data-testid="bazaar-combine-tiers" />}
        label="All tiers as one"
        title="One row per item: every tier's price read at one tier, by how much a tier adds for that item"
      />
      {state.combineTiers && (
        <Box sx={{ width: 190, px: 1 }} data-testid="bazaar-price-tier">
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Price at +{state.priceTier}
          </Typography>
          <Slider
            size="small"
            min={0}
            max={10}
            step={1}
            marks
            value={state.priceTier}
            onChange={(_e, v) => set({ priceTier: v })}
            valueLabelDisplay="auto"
            valueLabelFormat={(v) => `+${v}`}
          />
        </Box>
      )}
      <Tooltip title="Leave out a price more than four times above or below this item's usual price: one seller or buyer cannot move the shown prices by posting a wild number.">
        <FormControlLabel
          control={<Switch size="small" checked={state.ignoreOutliers} onChange={(_e, on) => set({ ignoreOutliers: on })} data-testid="bazaar-ignore-outliers" />}
          label="Ignore outliers"
        />
      </Tooltip>
    </>
  )
}

/** What the list leaves out and how it is shown: Hide No Drop, the offers list, and its CSV export. */
function ListControls({ state, set, onExport }: Props & { onExport: () => void }): JSX.Element {
  return (
    <>
      <FormControlLabel
        control={<Switch size="small" checked={state.hideNoTrade} onChange={(_e, on) => set({ hideNoTrade: on })} data-testid="bazaar-hide-notrade" />}
        label="Hide No Drop"
        title="Leave out items the wiki marks No Drop or No Trade"
      />
      <FormControlLabel
        control={<Switch size="small" checked={state.offers} onChange={(_e, on) => set({ offers: on })} data-testid="bazaar-offers-toggle" />}
        label="Offers list"
        title="Show every offer as it was said"
      />
      <Button size="small" variant="outlined" onClick={onExport} data-testid="bazaar-export">
        Export CSV
      </Button>
    </>
  )
}

export default function BazaarControls({ state, set, quests, onExport, pin }: Props & { quests: QuestOptions; onExport: () => void; pin?: ReactNode }): JSX.Element {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
      <FilterControls state={state} set={set} quests={quests} />
      <WindowControls state={state} set={set} />
      <ListControls state={state} set={set} onExport={onExport} />
      <ClearFilters view="bazaar" />
      {pin}
    </Stack>
  )
}
