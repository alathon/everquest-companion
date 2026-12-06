// DropObsSentList — the "What can be sent" list on the "Send my loot to the wiki" card, just above
// How to send, so a player reads every field before turning it on (owner, 2026-12-05). The words
// are `DROP_OBS_SENT` and `DROP_OBS_NEVER_SENT` (shared/dropObs.ts), which a unit test holds against
// the fields main sends (tests/dropObsSent.test.mts). The card's own looks: its bold body2 heading
// ("How to send"), its caption text and the bullet list its refused-reports list uses.

import type { JSX } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { DROP_OBS_NEVER_SENT, DROP_OBS_SENT } from '@shared/dropObs'

export function DropObsSentList(): JSX.Element {
  return (
    <Stack spacing={0.25} data-testid="drop-obs-sent">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        What can be sent
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {DROP_OBS_SENT.map((line) => (
          <Typography component="li" variant="caption" sx={{ color: 'text.secondary' }} key={line.words}>
            {line.words}
          </Typography>
        ))}
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="drop-obs-never-sent">
        {DROP_OBS_NEVER_SENT}
      </Typography>
    </Stack>
  )
}
