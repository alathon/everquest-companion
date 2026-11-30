// WikiDropsSetting — Preferences > Loot to the wiki > "Show the wiki's drop numbers on mob pages"
// (requirements/drop-db-submit.md, 2026-11-29). A network read, so it ships OFF (RULES.md rule 15):
// on, a mob page asks the wiki's drop database about that one mob, at most once a day, and shows
// "Wiki: 12% of 340 reported drops" beside your own per-kill figures. Nothing is sent but the mob's
// name; no sign-in is needed.
//
// ONE BORDER: PreferencesView wraps each item in an outlined Paper, so this renders a bare Stack.

import { type JSX, useEffect, useState } from 'react'
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material'

export function WikiDropsSetting(): JSX.Element {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    void window.eq
      .wikiDropsOn()
      .then((v) => {
        if (alive) setOn(v)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const change = (next: boolean): void => {
    setOn(next)
    void window.eq.setWikiDropsOn(next).then(setOn).catch(() => undefined)
  }
  return (
    <Stack spacing={0.5} data-testid="pref-wiki-drops">
      <FormControlLabel
        control={
          <Switch
            size="small"
            data-testid="pref-wiki-drops-switch"
            checked={on === true}
            disabled={on === null}
            onChange={(e) => change(e.target.checked)}
          />
        }
        label={<Typography variant="body2">Show the wiki&apos;s drop numbers on mob pages</Typography>}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {on === true
          ? "On. A mob page asks the wiki's drop database about that mob, once a day at most, and shows its share of reported loot beside your own per-kill rate."
          : "Off. Mob pages show your own drop rates only and ask the wiki nothing."}
      </Typography>
    </Stack>
  )
}
