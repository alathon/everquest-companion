// leveling/guide/GuideControls.tsx — what to rank, solo or group, how to group levels, kept loot.

import type { JSX } from 'react'
import { Box, Checkbox, FormControlLabel, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { GROUP_BYS, hasUnsplitMotes, type GroupBy, type GuideData, type GuidePick, type GuidePrefs, type GuideView } from '@shared/levelingGuide'
import { GROUP_COLOR, SOLO_COLOR } from './guideColors'

const VIEWS: readonly { view: GuideView; label: string }[] = [
  { view: 'levels', label: 'Levels/hr' },
  { view: 'gold', label: 'Gold/hr' },
  { view: 'potential', label: 'Major Potential/hr' }
]

const PICKS: readonly { pick: GuidePick; label: string; color?: string }[] = [
  { pick: 'S', label: 'Solo', color: SOLO_COLOR },
  { pick: 'G', label: 'Group', color: GROUP_COLOR },
  { pick: 'A', label: 'All' }
]

const Dot = ({ color }: { color: string }): JSX.Element => (
  <Box component="span" sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: color, mr: 0.75, display: 'inline-block' }} />
)

export default function GuideControls({
  prefs,
  set,
  rows
}: {
  prefs: GuidePrefs
  set: (patch: Partial<GuidePrefs>) => void
  /** the rows shown: Major Potential rows with no solo/group split (an older Developer's route) get a note */
  rows?: GuideData
}): JSX.Element {
  const unsplitPotential = prefs.view === 'potential' && rows !== undefined && hasUnsplitMotes(rows)
  return (
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <ToggleButtonGroup
        size="small"
        exclusive
        color="primary"
        value={prefs.view}
        onChange={(_e, next: GuideView | null) => {
          if (next !== null) set({ view: next })
        }}
      >
        {VIEWS.map((v) => (
          <ToggleButton key={v.view} value={v.view} sx={{ py: 0.25 }} data-testid={`guide-view-${v.view}`}>
            {v.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {/* every view, Major Potential too (owner, 2026-11-29: "they should have the same feeling, toggle for solo/group") */}
      <ToggleButtonGroup
        size="small"
        exclusive
        value={prefs.pick}
        onChange={(_e, next: GuidePick | null) => {
          if (next !== null) set({ pick: next })
        }}
      >
        {PICKS.map((p) => (
          <ToggleButton key={p.pick} value={p.pick} sx={{ py: 0.25 }} data-testid={`guide-pick-${p.pick}`}>
            {p.color !== undefined && <Dot color={p.color} />}
            {p.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <TextField
        select
        size="small"
        label="Group levels by"
        value={prefs.by}
        onChange={(e) => {
          set({ by: Number(e.target.value) as GroupBy, col: null })
        }}
        sx={{ width: 140 }}
        slotProps={{ htmlInput: { 'data-testid': 'guide-group-by' } }}
      >
        {GROUP_BYS.map((b) => (
          <MenuItem key={b} value={b}>
            {b}
          </MenuItem>
        ))}
      </TextField>
      {prefs.view === 'gold' && (
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={prefs.kept}
              onChange={(e) => {
                set({ kept: e.target.checked })
              }}
              slotProps={{ input: { 'aria-label': 'Count loot kept' } }}
              data-testid="guide-kept"
            />
          }
          label="Count loot kept, at best-vendor price"
          slotProps={{ typography: { variant: 'body2' } }}
        />
      )}
      {unsplitPotential && prefs.pick !== 'A' && (
        <Typography variant="body2" sx={{ color: 'text.secondary', flexBasis: '100%' }} data-testid="guide-potential-unsplit">
          These Major Potential numbers have no solo/group split yet, so Solo and Group show nothing for them. Pick All.
        </Typography>
      )}
    </Stack>
  )
}
