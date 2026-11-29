// leveling/guide/GuideTips.tsx — the three reminders at the top of the guide (owner, 2026-11-28).

import type { JSX } from 'react'
import { Box, Paper, Typography } from '@mui/material'

const TIPS: readonly { head: string; body: string }[] = [
  {
    head: 'D0 is usually the fastest leveling.',
    body: 'Mobs have less health and hit less hard, so you kill faster.'
  },
  {
    head: 'D4 is usually best for motes.',
    body: 'Mobs hit harder, have pets and more HP. D4 may also give slightly more XP per kill.'
  },
  {
    head: 'Grouping costs XP per kill.',
    body: 'A group that keeps killing fast can still come out ahead.'
  }
]

export default function GuideTips(): JSX.Element {
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} data-testid="guide-tips">
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
        Good to know
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.5 }}>
        {TIPS.map((t) => (
          <Typography component="li" variant="body2" key={t.head} sx={{ color: 'text.secondary' }}>
            <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>
              {t.head}
            </Box>{' '}
            {t.body}
          </Typography>
        ))}
      </Box>
    </Paper>
  )
}
