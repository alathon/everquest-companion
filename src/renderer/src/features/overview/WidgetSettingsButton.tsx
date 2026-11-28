// WidgetSettingsButton — the gear on an added widget's header: opens that widget's own settings.

import type { JSX } from 'react'
import { IconButton } from '@mui/material'
import SettingsIcon from '@mui/icons-material/Settings'
import { Tooltip } from '../../lib/Tooltip'

export function WidgetSettingsButton({ testId, onOpen }: { testId: string; onOpen: () => void }): JSX.Element {
  return (
    <Tooltip title="Change what this widget shows.">
      <IconButton size="small" aria-label="Widget settings" data-testid={testId} onClick={onOpen} sx={{ p: 0.25 }}>
        <SettingsIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  )
}
