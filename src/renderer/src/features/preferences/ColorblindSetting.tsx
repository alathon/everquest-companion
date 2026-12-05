// ColorblindSetting - Preferences > Appearance > Colorblind-friendly colours (owner, 2026-12-04:
// "i like your orange for red instead for colorblind mode"; shared/goodBad.ts). Off by default. On,
// the app's good / bad colours are the Okabe-Ito blue and orange (caution yellow), in the main window
// at once through the theme and in every open overlay through the storage they share. A localStorage
// bit like the left menu's sizes, so the card needs nothing from the hydration snapshot. The sample
// line draws in the live tokens, so the switch shows what it changed beside it.
// ONE BORDER: PreferencesView wraps each item, so this is a bare Stack.

import type { JSX } from 'react'
import { Box, FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import { useColorblindPref } from '../../lib/useColorblind'
import type { PrefItem } from './PreferencesView'

function Sample(): JSX.Element {
  return (
    <Box sx={{ display: 'flex', gap: 2, fontSize: 13, fontWeight: 600 }} data-testid="pref-colorblind-sample">
      <Box component="span" sx={{ color: 'success.main' }} data-testid="pref-colorblind-gain">
        Gain +12
      </Box>
      <Box component="span" sx={{ color: 'error.main' }} data-testid="pref-colorblind-loss">
        Loss -8
      </Box>
      <Box component="span" sx={{ color: 'warning.main' }} data-testid="pref-colorblind-warn">
        Caution
      </Box>
    </Box>
  )
}

function ColorblindSetting(): JSX.Element {
  const [on, setOn] = useColorblindPref()
  return (
    <Stack spacing={0.5} data-testid="pref-colorblind-card">
      <FormControlLabel
        control={
          <Switch size="small" data-testid="pref-colorblind" checked={on} onChange={(e) => setOn(e.target.checked)} />
        }
        label={<Typography variant="body2">Colorblind-friendly colours</Typography>}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="pref-colorblind-note">
        Blue and orange instead of green and red, the common standard for red-green colour blindness.
      </Typography>
      <Sample />
    </Stack>
  )
}

export const colorblindItem: PrefItem = {
  id: 'colorblind',
  label: 'Colorblind-friendly colours',
  keywords:
    'colorblind colourblind color colour blind blindness deuteranopia protanopia red green blue orange ' +
    'palette accessibility accessible vision eyes gain loss good bad okabe ito',
  content: <ColorblindSetting />
}
