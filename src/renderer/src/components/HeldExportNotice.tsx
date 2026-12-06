// components/HeldExportNotice.tsx — THE PROMPT TO RUN `/outputfile inventory`, on a screen whose held
// counts read it (owner, 2026-12-06: held items come from the export only, "make sure it's obvious they
// need to run that command (with the bank open, and with the dragon hoard and tradeskill depot open)").
//
// Two warnings in the app's notice look (MUI Alert with a title, as the Quests list's epics banner and
// the log-still-reading note): no export loaded yet, and items this screen counts that the log shows
// looted after the export (they count once the player exports again). Otherwise the quiet freshness
// line (OutputKindLine: the command, How, the export's age, when the app read it), or nothing where the
// screen already draws that line. The words are shared/outputs/heldExport.ts.

import type { JSX } from 'react'
import { Alert, AlertTitle } from '@mui/material'
import { heldExportState, heldExportWords, INVENTORY_EXPORT_COMMAND } from '@shared/outputs/heldExport'
import { CommandText } from '../lib/GameCommand'
import { formatAge } from '../lib/formatDate'
import { outputUpdatedMillis } from '../lib/outputFreshness'
import OutputKindLine, { useOutputStatus } from './OutputKindLine'

export interface HeldExportNoticeProps {
  /** when this app last read the export (`inventorySource.readAt`); null when none is loaded */
  loadedAt: number | null
  /** names of items this screen counts that the log shows looted after the export */
  lootedSince?: readonly string[]
  /** the quiet freshness line when there is nothing to warn about (off where the screen draws one) */
  freshLine?: boolean
  testId?: string
}

const CMDS = [INVENTORY_EXPORT_COMMAND]

/** Re-read the export now: main pushes the reload, the same path the automatic one takes. */
const refresh = (): void => {
  void window.eq.reloadInventory().catch(() => undefined)
}

export default function HeldExportNotice({ loadedAt, lootedSince = [], freshLine = true, testId = 'held-export' }: HeldExportNoticeProps): JSX.Element | null {
  const { status, ready } = useOutputStatus('inventory')
  if (!ready) return null
  const fileAt = outputUpdatedMillis(status?.updatedAt ?? undefined)
  const state = heldExportState(fileAt !== undefined && loadedAt !== null, lootedSince.length)
  const words = heldExportWords(state, lootedSince, formatAge(fileAt, Date.now(), 'long'))
  if (words === null) {
    return freshLine ? <OutputKindLine kind="inventory" quiet loadedAt={loadedAt} onRefresh={refresh} testId={`${testId}-fresh`} /> : null
  }
  return (
    <Alert severity="warning" data-testid={testId} data-state={state} sx={{ mb: 1.5 }}>
      <AlertTitle sx={{ mb: 0.25 }}>
        <CommandText text={words.title} cmds={CMDS} />
      </AlertTitle>
      <CommandText text={words.body} cmds={CMDS} />
    </Alert>
  )
}
