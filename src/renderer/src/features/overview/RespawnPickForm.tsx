// RespawnPickForm — a "Respawn timers" widget's settings: its name, how many clocks it lists, and
// which watched mobs it follows (none ticked follows every watched mob). The choices are the
// Timers tab's watch list; a mob is watched there, not here.

import type { JSX } from 'react'
import { useMemo } from 'react'
import { Box, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { EMPTY_RESPAWN_SNAP, type RespawnSnap } from '@shared/respawn'
import { RESPAWN_PICK_ROW_CHOICES, respawnPickChoices, respawnPickLabel, type RespawnSavedPick } from '@shared/respawnSavedPick'
import { useModule } from '../../lib/useModule'

interface Props {
  value: RespawnSavedPick
  onChange: (next: RespawnSavedPick) => void
}

export function RespawnPickForm({ value, onChange }: Props): JSX.Element {
  const snap = useModule<RespawnSnap>('respawn') ?? EMPTY_RESPAWN_SNAP
  const choices = useMemo(() => respawnPickChoices(snap), [snap])
  const picked = new Set(value.mobs)
  const toggle = (key: string, on: boolean): void => {
    onChange({ ...value, mobs: on ? [...value.mobs, key] : value.mobs.filter((m) => m !== key) })
  }
  return (
    <Stack spacing={1.5} sx={{ pt: 0.5 }} data-testid="overview-timers-form">
      <Stack direction="row" spacing={1.5}>
        <TextField
          size="small"
          label="Name"
          placeholder={respawnPickLabel({ ...value, title: '' })}
          value={value.title}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
          slotProps={{ htmlInput: { maxLength: 40 } }}
          sx={{ flex: 2 }}
        />
        <TextField select size="small" label="Clocks" value={value.rows} onChange={(e) => onChange({ ...value, rows: Number(e.target.value) })} sx={{ flex: 1 }}>
          {RESPAWN_PICK_ROW_CHOICES.some((n) => n === value.rows) ? null : <MenuItem value={value.rows}>{value.rows}</MenuItem>}
          {RESPAWN_PICK_ROW_CHOICES.map((n) => (
            <MenuItem key={n} value={n}>
              {n}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {choices.length === 0
          ? 'No mobs watched yet - watch one on the Timers tab, then pick it here.'
          : 'Tick the mobs to follow; none ticked follows every watched mob.'}
      </Typography>
      <Box sx={{ maxHeight: 260, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        {choices.map((c) => (
          <FormControlLabel
            key={c.key}
            control={<Checkbox size="small" checked={picked.has(c.key)} onChange={(_e, on) => toggle(c.key, on)} />}
            label={c.display}
            data-testid="overview-timers-pick"
          />
        ))}
      </Box>
    </Stack>
  )
}
