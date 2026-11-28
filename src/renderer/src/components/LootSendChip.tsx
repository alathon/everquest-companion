// LootSendChip — the title-bar item for "Send my loot to the wiki" (requirements/drop-db-submit.md,
// 2026-11-28 row):
//
//   [cloud] [=====-----] 5% · 3h 6m
//
// Built like PerfChip beside it: HIDDEN ENTIRELY unless the player turned it on (Preferences → Loot
// to the wiki, "Show the sending progress in the title bar"), and then only while loot is being
// sent and some is left. Off, manual between runs, and all caught up show nothing.
//
// The numbers are the card's own (dropObsView.ts `titleChipView`, from the status main already
// answers; dropObsLive.ts says how it is shared). Clicking it opens the card in Preferences, where
// the full bar, the count and the time left are.

import type { JSX } from 'react'
import { Box, LinearProgress, Typography } from '@mui/material'
import CloudUploadIcon from '@mui/icons-material/CloudUpload'
import { titleChipView, type ProgressTone } from '../features/preferences/dropObsView'
import { useDropObsInTitleBar, useDropObsLiveStatus } from '../features/preferences/dropObsLive'
import { Tooltip } from '../lib/Tooltip'

const TONE_COLOR: Record<ProgressTone, string> = { info: 'text.secondary', busy: 'text.secondary', done: 'success.main', warn: 'warning.main' }
const BAR_COLOR: Record<ProgressTone, 'primary' | 'success' | 'warning'> = { info: 'primary', busy: 'primary', done: 'success', warn: 'warning' }

export default function LootSendChip({ onOpen }: { onOpen: () => void }): JSX.Element | null {
  const [on] = useDropObsInTitleBar()
  const st = useDropObsLiveStatus(on)
  const view = st === null ? null : titleChipView(st)
  if (view === null) return null
  const color = TONE_COLOR[view.tone]
  return (
    <Box data-no-drag sx={{ WebkitAppRegion: 'no-drag', display: 'flex', alignItems: 'center' }}>
      <Tooltip title={view.title}>
        <Box
          component="button"
          type="button"
          data-testid="loot-send-chip"
          aria-label={view.title}
          onClick={onOpen}
          sx={{
            WebkitAppRegion: 'no-drag',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            height: 26,
            px: 1,
            borderRadius: 1,
            border: '1px solid',
            borderColor: view.tone === 'warn' ? color : 'divider',
            bgcolor: 'transparent',
            color,
            cursor: 'pointer',
            outline: 'none',
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
            transition: 'background-color 120ms, color 120ms, border-color 120ms',
            '& svg': { fontSize: 14 },
            '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' }
          }}
        >
          <CloudUploadIcon />
          <LinearProgress
            variant="determinate"
            value={view.fraction * 100}
            color={BAR_COLOR[view.tone]}
            sx={{ width: 48, height: 4, borderRadius: 2 }}
          />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            {view.text}
          </Typography>
        </Box>
      </Tooltip>
    </Box>
  )
}
