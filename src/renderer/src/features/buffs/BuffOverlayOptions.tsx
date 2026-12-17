import type { JSX } from 'react'
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import { useBuffAllow } from './useBuffAllow'

export function BuffOverlayOptions(): JSX.Element {
  const { prefs, setShowMissing, setSelfOnly } = useBuffAllow(window.eq)
  return (
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1 }}>
      <Typography variant="caption" color="text.secondary">Buffs overlay:</Typography>
      <FormControlLabel
        disabled={!prefs.optIn}
        control={
          <Switch
            size="small"
            checked={prefs.showMissing === true}
            data-testid="buffs-overlay-show-missing"
            slotProps={{ input: { 'aria-label': 'Show checked buffs when missing' } }}
            onChange={(e) => setShowMissing(e.target.checked)}
          />
        }
        label={<Typography variant="caption">Show checked buffs when missing</Typography>}
        sx={{ ml: 0 }}
      />
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={prefs.selfOnly === true}
            data-testid="buffs-overlay-self-only"
            slotProps={{ input: { 'aria-label': 'Only show my buffs' } }}
            onChange={(e) => setSelfOnly(e.target.checked)}
          />
        }
        label={<Typography variant="caption">Only show my buffs</Typography>}
        sx={{ ml: 0 }}
      />
    </Stack>
  )
}
