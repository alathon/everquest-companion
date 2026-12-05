// UnknownSourceSwitch — the Buffs tab's "Show buffs from unknown sources" switch (fork PR #23).
//
// A buff that lands on you with no cast line (a potion, an instant click, a stranger's buff) is
// drawn by the ENGINE as caster `Unknown source`, on by default (shared/buffTrust.ts, "UNKNOWN
// SOURCE"). This switch is that preference's only control: off is the old rule, nothing without a
// cast line, from the next landing on (a row already drawn runs out). It is an engine input, not a
// display filter, so the Buffs tab, both timer windows and the Overview cards all follow it from
// the one stored value.
//
// It sits beside "Only track buffs and debuffs I check" because both decide what the timer
// windows draw. Saves go through their own channel (`setBuffUnknownSource`), merged on main, so
// the Preferences caster list never turns it back.

import type { JSX } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { FormControlLabel, Switch, Typography } from '@mui/material'
import { DEFAULT_BUFF_TRUST_PREFS } from '@shared/buffTrust'
import { Tooltip } from '../../lib/Tooltip'
import { peekPrefsSnapshot, recordPref } from '../preferences/prefsSnapshot'

/** The last value this window heard, so a remount draws it at once instead of the default. */
let held: boolean | null = null

function useUnknownSource(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(
    () => held ?? peekPrefsSnapshot()?.buffTrust.unknownSource ?? DEFAULT_BUFF_TRUST_PREFS.unknownSource
  )
  useEffect(() => {
    void window.eq.getBuffTrust().then((p) => {
      held = p.unknownSource
      setOn(p.unknownSource)
    })
  }, [])
  const set = useCallback((next: boolean) => {
    setOn(next)
    void window.eq.setBuffUnknownSource(next).then((p) => {
      held = p.unknownSource
      setOn(p.unknownSource)
      recordPref('buffTrust', p)
    })
  }, [])
  return [on, set]
}

export function UnknownSourceSwitch(): JSX.Element {
  const [on, setOn] = useUnknownSource()
  return (
    <Tooltip title="Potions, clicked items and strangers' buffs that land on you with no cast line">
      <FormControlLabel
        control={
          <Switch
            size="small"
            checked={on}
            data-testid="buffs-unknown-source"
            data-on={on ? 'true' : 'false'}
            slotProps={{ input: { 'aria-label': 'Show buffs from unknown sources' } }}
            onChange={(e) => {
              setOn(e.target.checked)
            }}
          />
        }
        label={
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Show buffs from unknown sources
          </Typography>
        }
        sx={{ ml: 0 }}
      />
    </Tooltip>
  )
}
