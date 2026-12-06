// aa/AaUnspentLine.tsx — the Points card's warning line (owner, 2026-11-25): the unspent count's state
// against the 50-point cap, as the nav row's "!" shows it, and the Unspent AA points alert's N beside it.
// The switch beside the count (2026-12-05) turns the warning on or off for this character; off, it
// stays off until the player turns it back on.

import { type JSX, useState } from 'react'
import { FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material'
import { AA_POINT_CAP, AA_POINTS_WARN_AT, type AaPointsWarnFor } from '@shared/aaPointsWarn'
import { Tooltip } from '../../lib/Tooltip'
import { useAaAlertAt, useAaPointsWarn, useAaUnspent } from './useAaUnspent'

const UNSPENT_TIP = 'From your log: the last "You now have" count, less purchases since.'
const ALERT_AT_TIP = "Turn on the Alerts tab's Unspent AA points alert to hear this."
const SWITCH_TIP = `On: a "!" on the Alt. Adv. row from ${String(AA_POINTS_WARN_AT)} unspent points, red at ${String(AA_POINT_CAP)}, where you stop earning AA points (level experience goes on). Off: no "!" for this character until you switch it back on. The app cannot see your other loadouts, so only you know whether the points can still be spent. The sound alert is set on the Alerts tab.`
const NO_CHARACTER_TIP = 'Waits for your log to name the character.'

function countColor(warn: AaPointsWarnFor | null): string {
  if (warn?.state !== 'warn') return 'text.secondary'
  return warn.cap ? 'error.main' : 'warning.main'
}

/** "Unspent: N of 50": amber from 45, red at 50, " !"; " · warning off" while the player has it off. */
function UnspentCount({ unspent, warn }: { unspent: number; warn: AaPointsWarnFor | null }): JSX.Element {
  const said = warn === null ? '' : warn.state === 'warn' ? ' !' : ' · warning off'
  return (
    <Tooltip title={warn?.tip ?? UNSPENT_TIP}>
      <Typography variant="body2" sx={{ color: countColor(warn), whiteSpace: 'nowrap' }} data-testid="aa-unspent" data-state={warn?.state ?? 'none'}>
        {`Unspent: ${String(unspent)} of ${String(AA_POINT_CAP)}${said}`}
      </Typography>
    </Tooltip>
  )
}

/** The warning's switch for this character. */
function WarnSwitch({ on, setOn, canSet }: { on: boolean; setOn: (on: boolean) => void; canSet: boolean }): JSX.Element {
  return (
    <Tooltip title={canSet ? SWITCH_TIP : NO_CHARACTER_TIP}>
      <FormControlLabel
        control={<Switch size="small" checked={on} disabled={!canSet} onChange={(_e, v) => setOn(v)} slotProps={{ input: { 'aria-label': 'Unspent points warning' } }} data-testid="aa-unspent-warn-switch" />}
        label={`Warn at ${String(AA_POINTS_WARN_AT)}+`}
        slotProps={{ typography: { variant: 'body2' } }}
        sx={{ mr: 0, whiteSpace: 'nowrap' }}
      />
    </Tooltip>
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

/** The count line, the warning's switch and the alert's N, for `character`. */
export function AaUnspentLine({ character }: { character: string | null }): JSX.Element | null {
  const unspent = useAaUnspent()
  const { warn, on, setOn, canSet } = useAaPointsWarn(unspent, character)
  if (unspent === null) return null
  // One wrapping row: on a narrow card the switch or the alert's N moves down, never squeezed or broken.
  return (
    <Stack direction="row" useFlexGap sx={{ alignItems: 'center', mt: 1, flexWrap: 'wrap', columnGap: 1.5, rowGap: 1.5 }}>
      <UnspentCount unspent={unspent} warn={warn} />
      <WarnSwitch on={on} setOn={setOn} canSet={canSet} />
      <AlertAtField />
    </Stack>
  )
}
