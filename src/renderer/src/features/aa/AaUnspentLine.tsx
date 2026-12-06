// aa/AaUnspentLine.tsx — the Points card's warning line (owner, 2026-11-25): the unspent count's state
// against the 50-point cap, as the nav row's "!" shows it, and the Unspent AA points alert's N beside it.
// From 45 (2026-12-05): Ignore hides the "!" for this character until a new AA opens to buy, and Warn
// me again undoes it; with nothing left to buy the line says so and no "!" shows anywhere.

import { type JSX, useState } from 'react'
import { Button, Stack, TextField, Typography } from '@mui/material'
import { AA_POINT_CAP, type AaOpen, type AaPointsWarnFor } from '@shared/aaPointsWarn'
import { Tooltip } from '../../lib/Tooltip'
import { useAaAlertAt, useAaPointsWarn, useAaUnspent } from './useAaUnspent'

const UNSPENT_TIP = 'From your log: the last "You now have" count, less purchases since.'
const ALERT_AT_TIP = "Turn on the Alerts tab's Unspent AA points alert to hear this."
const IGNORE_TIP = 'Hide this warning for this character. It comes back when an AA you cannot buy now opens up: a new level, another loadout, or a new AA.'

/** The tab's small text button (the Can't tell card's "I have it"). */
export const AA_TEXT_BUTTON_SX = { textTransform: 'none', py: 0, minWidth: 0, whiteSpace: 'nowrap' } as const

/** What follows the count for each state. */
const SAID: Record<AaPointsWarnFor['state'], string> = { warn: ' !', ignored: ' · warning ignored', maxed: ' · nothing left to buy' }

function countColor(warn: AaPointsWarnFor | null): string {
  if (warn?.state !== 'warn') return 'text.secondary'
  return warn.cap ? 'error.main' : 'warning.main'
}

/** "Unspent: N of 50" and its state: amber from 45, red at 50, with Ignore; ignored, with Warn me again. */
function UnspentCount({ unspent, warn, ignore, unignore }: { unspent: number; warn: AaPointsWarnFor | null; ignore: () => void; unignore: () => void }): JSX.Element {
  return (
    <>
      <Tooltip title={warn?.tip ?? UNSPENT_TIP}>
        <Typography variant="body2" sx={{ color: countColor(warn), whiteSpace: 'nowrap' }} data-testid="aa-unspent" data-state={warn?.state ?? 'none'}>
          {`Unspent: ${String(unspent)} of ${String(AA_POINT_CAP)}${warn === null ? '' : SAID[warn.state]}`}
        </Typography>
      </Tooltip>
      {warn?.state === 'warn' && (
        <Tooltip title={IGNORE_TIP}>
          <Button size="small" sx={AA_TEXT_BUTTON_SX} onClick={ignore} data-testid="aa-unspent-ignore">
            Ignore
          </Button>
        </Tooltip>
      )}
      {warn?.state === 'ignored' && (
        <Button size="small" sx={AA_TEXT_BUTTON_SX} onClick={unignore} data-testid="aa-unspent-unignore">
          Warn me again
        </Button>
      )}
    </>
  )
}

/** The Unspent AA points alert's N. */
function AlertAtField(): JSX.Element {
  const [at, setAt] = useAaAlertAt()
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (): void => {
    if (draft !== null && draft.trim() !== '') setAt(Number(draft))
    setDraft(null)
  }
  return (
    <Tooltip title={ALERT_AT_TIP}>
      <TextField
        size="small"
        type="number"
        label="Alert at"
        value={draft ?? String(at)}
        onChange={(e) => {
          setDraft(e.target.value)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
        sx={{ width: 90 }}
        slotProps={{ htmlInput: { min: 1, max: AA_POINT_CAP, 'data-testid': 'aa-alert-at' } }}
      />
    </Tooltip>
  )
}

/** The count line and the alert's N, for the character's own combo (`open`: what points could buy now). */
export function AaUnspentLine({ character, open }: { character: string | null; open: AaOpen }): JSX.Element | null {
  const unspent = useAaUnspent()
  const { warn, ignore, unignore } = useAaPointsWarn(unspent, character, open)
  if (unspent === null) return null
  // One wrapping row: on a narrow card the button or the alert's N moves down, never squeezed or broken.
  return (
    <Stack direction="row" useFlexGap sx={{ alignItems: 'center', mt: 1, flexWrap: 'wrap', columnGap: 1.5, rowGap: 1.5 }}>
      <UnspentCount unspent={unspent} warn={warn} ignore={ignore} unignore={unignore} />
      <AlertAtField />
    </Stack>
  )
}
