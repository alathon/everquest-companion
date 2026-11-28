// RespawnTimersCard — an Overview widget following the watched mobs the player picked, in any
// zone (plan Phase 2: "Timers for a chosen list of mobs"). The `respawn` module the Timers tab
// reads, and its own clock words; `respawnPickView` (shared/respawnSavedPick.ts) picks the rows.

import type { JSX } from 'react'
import { useMemo } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { EMPTY_RESPAWN_SNAP, type RespawnSnap } from '@shared/respawn'
import { respawnPickLabel, respawnPickView, type RespawnPickRow, type RespawnSavedPick } from '@shared/respawnSavedPick'
import { useModule } from '../../lib/useModule'
import { useSecondsClock } from '../../lib/useSecondsClock'
import { fmtDuration } from '../buffs/format'
import { DashCard, QuietNote } from '../combat/combatShared'
import { OpenTabButton } from './OpenTabButton'
import { WidgetSettingsButton } from './WidgetSettingsButton'

function clockColor(row: RespawnPickRow): string {
  if (row.seen) return 'success.main'
  return row.due ? 'warning.main' : 'text.primary'
}

function Row({ row }: { row: RespawnPickRow }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} data-testid="overview-timer-row" sx={{ alignItems: 'baseline', minWidth: 0, py: 0.3 }}>
      <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
        <Typography variant="body2" noWrap>
          {row.display}
        </Typography>
        {row.zone !== '' && (
          <Typography variant="caption" component="div" noWrap sx={{ color: 'text.secondary', lineHeight: 1.2 }}>
            {row.zone}
          </Typography>
        )}
      </Box>
      <Box sx={{ flexGrow: 1 }} />
      <Typography variant="body2" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontWeight: row.seen ? 700 : 400, color: clockColor(row) }}>
        {row.label}
      </Typography>
    </Stack>
  )
}

export interface RespawnTimersCardProps {
  id: string
  settings: RespawnSavedPick
  onOpenTimers: () => void
  onEditSettings: () => void
}

export function RespawnTimersCard({ id, settings, onOpenTimers, onEditSettings }: RespawnTimersCardProps): JSX.Element {
  const snap = useModule<RespawnSnap>('respawn') ?? EMPTY_RESPAWN_SNAP
  const nowMs = useSecondsClock(snap.rows.length > 0)
  const view = useMemo(() => respawnPickView(snap, settings, nowMs, fmtDuration), [snap, settings, nowMs])
  const more = view.total - view.rows.length
  return (
    <DashCard
      title={respawnPickLabel(settings)}
      testId={`overview-widget-${id}`}
      right={
        <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0 }}>
          <WidgetSettingsButton testId={`overview-settings-${id}`} onOpen={onEditSettings} />
          <OpenTabButton label="Open Timers" testId={`overview-open-timers-${id}`} onOpen={onOpenTimers} />
        </Stack>
      }
    >
      {view.rows.length === 0 ? (
        <QuietNote>
          {view.watched === 0
            ? 'No mobs watched - watch a mob on the Timers tab to time it here.'
            : settings.mobs.length === 0
              ? 'No respawn clocks running right now.'
              : 'No clocks running for the mobs picked here right now.'}
        </QuietNote>
      ) : (
        <>
          {view.rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
          {more > 0 && (
            <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.25 }}>
              {`and ${String(more)} more on the Timers tab`}
            </Typography>
          )}
        </>
      )}
    </DashCard>
  )
}
