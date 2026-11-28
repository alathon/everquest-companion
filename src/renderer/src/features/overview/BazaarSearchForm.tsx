// BazaarSearchForm — a saved Bazaar search's settings, in the Overview widget's settings dialog:
// the Bazaar tab's own filters (shared/bazaarSavedSearch.ts), the order, the name and how many
// items to list. Controlled: the dialog holds the draft and saves it.

import type { JSX } from 'react'
import { FormControlLabel, MenuItem, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material'
import type { BazaarDir, BazaarSort } from '@shared/bazaar'
import {
  BAZAAR_MAX_PRICE_TIER,
  BAZAAR_SEARCH_ROW_CHOICES,
  BAZAAR_SHOW_LABEL,
  MIN_PRICES,
  SINCE_DAYS,
  bazaarSearchLabel,
  type BazaarSavedSearch,
  type BazaarShow
} from '@shared/bazaarSavedSearch'
import { TRADESKILLS } from '@shared/tradeskills'

/** The orders a widget offers, as `key:a|d`. */
const SORTS: { value: string; label: string }[] = [
  { value: 'lastDay:d', label: 'Newest seen first' },
  { value: 'asking:a', label: 'Cheapest asking first' },
  { value: 'asking:d', label: 'Dearest asking first' },
  { value: 'move:d', label: 'Biggest price rise first' },
  { value: 'volume:d', label: 'Most traded first' },
  { value: 'offers:d', label: 'Most offers first' },
  { value: 'item:a', label: 'By name' }
]

const sortValue = (s: BazaarSort): string => `${s.key}:${s.desc ? 'd' : 'a'}`

function sortOf(value: string): BazaarSort {
  const [key, dir] = value.split(':')
  return { key: key as BazaarSort['key'], desc: dir === 'd' }
}

interface Props {
  value: BazaarSavedSearch
  onChange: (next: BazaarSavedSearch) => void
}

/** Which items: the search, direction, Show, price floor, tradeskill and quest. */
function WhichItems({ value, onChange }: Props): JSX.Element {
  const set = (patch: Partial<BazaarSavedSearch>): void => {
    onChange({ ...value, ...patch })
  }
  return (
    <>
      <TextField
        size="small"
        label="Item or search"
        placeholder="Part of an item name"
        value={value.text}
        onChange={(e) => set({ text: e.target.value })}
        slotProps={{ htmlInput: { 'data-testid': 'overview-bazaar-text', maxLength: 80 } }}
      />
      <ToggleButtonGroup size="small" exclusive value={value.dir} onChange={(_e, v: BazaarDir | 'all' | null) => v !== null && set({ dir: v })}>
        <ToggleButton value="all">All</ToggleButton>
        <ToggleButton value="sell">Selling</ToggleButton>
        <ToggleButton value="buy">Buying</ToggleButton>
        <ToggleButton value="trade">Trading</ToggleButton>
      </ToggleButtonGroup>
      <Stack direction="row" spacing={1.5}>
        <TextField select size="small" label="Show" value={value.show} onChange={(e) => set({ show: e.target.value as BazaarShow })} sx={{ flex: 1 }}>
          {(Object.keys(BAZAAR_SHOW_LABEL) as BazaarShow[]).map((k) => (
            <MenuItem key={k} value={k}>
              {BAZAAR_SHOW_LABEL[k]}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Price" value={value.minPrice} onChange={(e) => set({ minPrice: Number(e.target.value) })} sx={{ flex: 1 }}>
          {MIN_PRICES.map((m) => (
            <MenuItem key={m.pp} value={m.pp}>
              {m.label}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Stack direction="row" spacing={1.5}>
        <TextField select size="small" label="Tradeskill" value={value.tradeskill} onChange={(e) => set({ tradeskill: e.target.value })} sx={{ flex: 1 }}>
          <MenuItem value="">Any</MenuItem>
          {TRADESKILLS.map((t) => (
            <MenuItem key={t} value={t}>
              {t}
            </MenuItem>
          ))}
        </TextField>
        <TextField size="small" label="Quest" placeholder="Part of a quest name" value={value.quest} onChange={(e) => set({ quest: e.target.value })} sx={{ flex: 1 }} />
      </Stack>
    </>
  )
}

/** How prices are read: days, All tiers as one with its tier, Ignore outliers, Hide No Drop. */
function HowPriced({ value, onChange }: Props): JSX.Element {
  const set = (patch: Partial<BazaarSavedSearch>): void => {
    onChange({ ...value, ...patch })
  }
  return (
    <>
      <Stack direction="row" spacing={1.5}>
        <TextField select size="small" label="Days" value={value.sinceDays} onChange={(e) => set({ sinceDays: Number(e.target.value) })} sx={{ flex: 1 }}>
          {SINCE_DAYS.some((d) => d.days === value.sinceDays) ? null : <MenuItem value={value.sinceDays}>Last {value.sinceDays} days</MenuItem>}
          {SINCE_DAYS.map((d) => (
            <MenuItem key={d.days} value={d.days}>
              {d.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Price at"
          disabled={!value.combineTiers}
          value={value.priceTier}
          onChange={(e) => set({ priceTier: Number(e.target.value) })}
          sx={{ flex: 1 }}
        >
          {Array.from({ length: BAZAAR_MAX_PRICE_TIER + 1 }, (_v, t) => (
            <MenuItem key={t} value={t}>
              +{t}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Stack direction="row" sx={{ flexWrap: 'wrap' }}>
        <FormControlLabel control={<Switch size="small" checked={value.combineTiers} onChange={(_e, on) => set({ combineTiers: on })} />} label="All tiers as one" />
        <FormControlLabel control={<Switch size="small" checked={value.ignoreOutliers} onChange={(_e, on) => set({ ignoreOutliers: on })} />} label="Ignore outliers" />
        <FormControlLabel control={<Switch size="small" checked={value.hideNoTrade} onChange={(_e, on) => set({ hideNoTrade: on })} />} label="Hide No Drop" />
      </Stack>
    </>
  )
}

/** The widget itself: its name, order and length. */
function HowListed({ value, onChange }: Props): JSX.Element {
  const set = (patch: Partial<BazaarSavedSearch>): void => {
    onChange({ ...value, ...patch })
  }
  const current = sortValue(value.sort)
  const sorts = SORTS.some((s) => s.value === current) ? SORTS : [{ value: current, label: 'As pinned from the tab' }, ...SORTS]
  return (
    <>
      <TextField
        size="small"
        label="Name"
        placeholder={bazaarSearchLabel({ ...value, title: '' })}
        value={value.title}
        onChange={(e) => set({ title: e.target.value })}
        slotProps={{ htmlInput: { 'data-testid': 'overview-bazaar-title', maxLength: 40 } }}
      />
      <Stack direction="row" spacing={1.5}>
        <TextField select size="small" label="Order" value={current} onChange={(e) => set({ sort: sortOf(e.target.value) })} sx={{ flex: 2 }}>
          {sorts.map((s) => (
            <MenuItem key={s.value} value={s.value}>
              {s.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Items" value={value.rows} onChange={(e) => set({ rows: Number(e.target.value) })} sx={{ flex: 1 }}>
          {BAZAAR_SEARCH_ROW_CHOICES.some((n) => n === value.rows) ? null : <MenuItem value={value.rows}>{value.rows}</MenuItem>}
          {BAZAAR_SEARCH_ROW_CHOICES.map((n) => (
            <MenuItem key={n} value={n}>
              {n}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
    </>
  )
}

export function BazaarSearchForm({ value, onChange }: Props): JSX.Element {
  return (
    <Stack spacing={1.5} sx={{ pt: 0.5 }} data-testid="overview-bazaar-form">
      <HowListed value={value} onChange={onChange} />
      <WhichItems value={value} onChange={onChange} />
      <HowPriced value={value} onChange={onChange} />
    </Stack>
  )
}
