// FactionsPickCard — an Overview widget following the factions the player picked (plan Phase 2:
// "Factions narrowed to the ones being worked"). The Factions tab's own live rows (the dump plus
// the log's receipts since, `useFactionData`); `factionPickView` (shared/factionSavedPick.ts)
// keeps the picked ones in the player's order.

import type { JSX } from 'react'
import { useMemo } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { factionPickLabel, factionPickView, type FactionSavedPick, type FactionStandingRow } from '@shared/factionSavedPick'
import { useFactionData } from '../factions/useFactionRows'
import { DashCard, QuietNote } from '../combat/combatShared'
import { OpenTabButton } from './OpenTabButton'
import { WidgetSettingsButton } from './WidgetSettingsButton'
import { CommandText } from '../../lib/GameCommand'

function Row({ row }: { row: FactionStandingRow }): JSX.Element {
  return (
    <Box data-testid="overview-faction-row" sx={{ py: 0.3, minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>
          {row.name}
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Typography variant="body2" sx={{ flexShrink: 0, color: row.color, fontWeight: 600 }}>
          {row.label}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Box sx={{ flexGrow: 1, height: 4, borderRadius: 2, bgcolor: 'action.hover', overflow: 'hidden' }}>
          <Box sx={{ width: `${String(row.pct)}%`, height: '100%', bgcolor: row.color }} />
        </Box>
        <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
          {row.toMax <= 0 ? `${row.standing.toLocaleString()} · max` : `${row.standing.toLocaleString()} · ${row.toMax.toLocaleString()} to max`}
        </Typography>
      </Stack>
    </Box>
  )
}

export interface FactionsPickCardProps {
  id: string
  settings: FactionSavedPick
  onOpenFactions: () => void
  onEditSettings: () => void
}

function emptyNote(dump: boolean, settings: FactionSavedPick): string {
  if (!dump) return 'Type /outputfile faction in game to see your standings here.'
  if (settings.factions.length === 0) return 'No factions picked - pick some with the gear.'
  return 'None of the picked factions are in this character\'s faction file.'
}

export function FactionsPickCard({ id, settings, onOpenFactions, onEditSettings }: FactionsPickCardProps): JSX.Element {
  const { rows } = useFactionData()
  const view = useMemo(() => factionPickView(rows ?? [], settings), [rows, settings])
  return (
    <DashCard
      title={factionPickLabel(settings)}
      testId={`overview-widget-${id}`}
      right={
        <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0 }}>
          <WidgetSettingsButton testId={`overview-settings-${id}`} onOpen={onEditSettings} />
          <OpenTabButton label="Open Factions" testId={`overview-open-factions-${id}`} onOpen={onOpenFactions} />
        </Stack>
      }
    >
      {view.rows.length === 0 ? (
        <QuietNote><CommandText text={emptyNote(rows !== null, settings)} cmds={['/outputfile faction']} /></QuietNote>
      ) : (
        <>
          {view.rows.map((row) => (
            <Row key={row.key} row={row} />
          ))}
          {view.missing > 0 && (
            <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.25 }}>
              {`${String(view.missing)} picked not in this character's faction file`}
            </Typography>
          )}
        </>
      )}
    </DashCard>
  )
}
