// ExpansionsSetting — Preferences > Expansions (owner, 2026-11-28: "Lets flip it automatically on
// Dec 8, but put a section somewhere in prefernces where they can have checkbox to include
// expansions like base, nektroplos castle, kunark, etc with the dates they were released. So they
// can turn them off themselves to not include them in the current era";
// docs/community/requirements/expansions-era.md).
//
// One checkbox per dated release (`shared/expansions.ts listedExpansions`), on by default, then an
// Unannounced group (undated releases: Velious), off by default and tickable for research. A red "!"
// (`components/EraWarning.tsx`) marks a row whose choice disagrees with the dates or the log. A release
// counts from its date by itself; unticking it keeps it out of the current era. The base game is
// always in (default taken: without it nothing is in era). Main stores the choice and pushes it to
// every window (`main/ipc/expansions.ts`), and the era verdicts follow it (`shared/eraScope.ts`).
//
// STATE, NEVER PROCESS: the captions say what is in era and from when. A control never paints a
// value it does not know (JOS-340), so the card draws nothing until main has answered.

import { type JSX, useCallback, useEffect, useState } from 'react'
import { Checkbox, FormControlLabel, Stack, Typography } from '@mui/material'
import HistoryEduIcon from '@mui/icons-material/HistoryEdu'
import {
  currentEraLabelAt,
  expansionReleased,
  expansionTicked,
  listedExpansions,
  toggleExpansion,
  unannouncedExpansions,
  type Expansion,
  type ExpansionId,
  type ExpansionPrefs
} from '@shared/expansions'
import { eraNow } from '@shared/eraScope'
import { EraWarning } from '../../components/EraWarning'
import type { PrefSection } from './PreferencesView'

function useExpansionPrefs(): [ExpansionPrefs | null, (next: ExpansionPrefs) => void] {
  const [prefs, setPrefs] = useState<ExpansionPrefs | null>(null)
  useEffect(() => {
    let live = true
    void window.eq.getExpansionPrefs().then((p) => {
      if (live) setPrefs(p)
    })
    const off = window.eq.onExpansionPrefs(setPrefs)
    return () => {
      live = false
      off()
    }
  }, [])
  const update = useCallback((next: ExpansionPrefs) => {
    // Optimistic for the boxes only. The era scope moves on main's push (`useExpansionPrefsFeed`),
    // which is also what redraws the views; applying it here first would swallow that redraw.
    setPrefs(next)
    void window.eq.setExpansionPrefs(next).then(setPrefs)
  }, [])
  return [prefs, update]
}

function dateText(d: Date): string {
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

function caption(x: Expansion, now: Date, prefs: ExpansionPrefs): string {
  if (x.released === null)
    return 'No release date yet. Tick it to look at it as if it were in the current era (research only).'
  const when = dateText(x.released)
  const zones = x.zones === undefined ? '' : ` (${x.zones.join(', ')})`
  if (!expansionReleased(x, now))
    return prefs.decided.includes(x.id)
      ? `Opens ${when}${zones}. You set this box, so it stays as you left it on the day.`
      : `Opens ${when}${zones}. Ticked for you that day; untick it any time.`
  if (x.locked === true) return `Released ${when}. Always included.`
  return `Released ${when}${zones}.`
}

function ExpansionRow({
  x,
  prefs,
  onToggle
}: {
  x: Expansion
  prefs: ExpansionPrefs
  onToggle: (id: ExpansionId, on: boolean) => void
}): JSX.Element {
  const checked = expansionTicked(x, eraNow(), prefs)
  return (
    <Stack spacing={0} data-testid={`pref-expansion-${x.id}`}>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={checked}
              disabled={x.locked === true}
              onChange={(e) => onToggle(x.id, e.target.checked)}
            />
          }
          label={<Typography variant="body2">{x.label}</Typography>}
        />
        <EraWarning only={x.id} prefs={prefs} />
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary', pl: 4 }}>
        {caption(x, eraNow(), prefs)}
      </Typography>
    </Stack>
  )
}

export function ExpansionsSetting(): JSX.Element | null {
  const [prefs, update] = useExpansionPrefs()
  if (prefs === null) return null
  const toggle = (id: ExpansionId, on: boolean): void => update(toggleExpansion(prefs, id, on))
  return (
    <Stack spacing={1} data-testid="pref-expansions">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Include in the current era. Out-of-era items, mobs, quests, spells and zones are hidden from the lists that
        recommend, and tagged in searches. Anything your own log has met still counts.
      </Typography>
      {listedExpansions().map((x) => (
        <ExpansionRow key={x.id} x={x} prefs={prefs} onToggle={toggle} />
      ))}
      <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 2 }}>
        Unannounced
      </Typography>
      {unannouncedExpansions().map((x) => (
        <ExpansionRow key={x.id} x={x} prefs={prefs} onToggle={toggle} />
      ))}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {`Current era today: ${currentEraLabelAt(eraNow(), prefs)}.`}
        <EraWarning prefs={prefs} />
      </Typography>
    </Stack>
  )
}

export function expansionsSection(): PrefSection {
  return {
    id: 'expansions',
    label: 'Expansions',
    icon: <HistoryEduIcon fontSize="small" />,
    items: [
      {
        id: 'expansions',
        label: 'Include in current era',
        keywords:
          'era expansion kunark nektropos classic base game release date out of era current era velious unannounced research',
        content: <ExpansionsSetting />
      }
    ]
  }
}
