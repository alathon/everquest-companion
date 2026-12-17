// spells/SpellOfferWants.tsx - which spells other players offer are worth knowing about, and where to be told (owner,
// 2026-12-16: "only mag enc above level 50 spells matter"; "exclude spells i already own or have scribed"; "integrated into
// the standard alerting process, and the event log ... by default alerts off and only event log"). The alert switch here IS
// the Alerts tab's "Spell scroll offered in chat".

import { useEffect, useState, type JSX } from 'react'
import { Checkbox, FormControlLabel, Stack, Typography } from '@mui/material'
import { CLASS_ABBRS } from '@shared/classCombo'
import { classDisplayName } from '@shared/spellLevels'
import { SPELL_OFFER_ALERT_ID } from '@shared/spellOffers'
import type { AlertDef } from '@shared/types'
import ChipMultiSelect from '../../components/ChipMultiSelect'
import { currentDefs, onAlertStoreChange, refreshAlertStore } from '../alerts/player'
import { LevelRange, levelRangeOf, type LevelDraft } from './LevelRange'
import { setSpellOfferPrefs, useSpellOfferPrefs } from './spellOfferPrefs'

/** The seeded alert as the Alerts tab has it; undefined before the list is read, null once the player deleted it. */
function useOfferAlert(): AlertDef | null | undefined {
  const [alert, setAlert] = useState<AlertDef | null | undefined>(undefined)
  useEffect(() => {
    const off = onAlertStoreChange(() => {
      setAlert(currentDefs().find((d) => d.id === SPELL_OFFER_ALERT_ID) ?? null)
    })
    void refreshAlertStore().catch(() => undefined)
    return () => {
      off()
    }
  }, [])
  return alert
}

function Tick(p: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; testId: string }): JSX.Element {
  return (
    <FormControlLabel
      sx={{ m: 0 }}
      slotProps={{ typography: { variant: 'body2' } }}
      disabled={p.disabled}
      control={
        <Checkbox
          size="small"
          checked={p.checked}
          onChange={(e) => {
            p.onChange(e.target.checked)
          }}
          slotProps={{ input: { 'data-testid': p.testId } as React.InputHTMLAttributes<HTMLInputElement> }}
        />
      }
      label={p.label}
    />
  )
}

export function SpellOfferWants(): JSX.Element {
  const prefs = useSpellOfferPrefs()
  const alert = useOfferAlert()
  const [levels, setLevels] = useState<LevelDraft>({ min: String(prefs.minLevel ?? ''), max: String(prefs.maxLevel ?? '') })
  return (
    <Stack spacing={1} data-testid="spell-offer-wants">
      <Typography variant="subtitle2">Offers I want to know about</Typography>
      <Typography variant="caption" color="text.secondary">
        When another player offers spells on a channel you can see, with a message made here or in their own words.
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <ChipMultiSelect
          options={CLASS_ABBRS}
          value={prefs.classes}
          onChange={(classes) => {
            setSpellOfferPrefs({ classes })
          }}
          label="Classes"
          placeholder="every class"
          optionLabel={classDisplayName}
          minWidth={220}
          testId="spell-wants-classes"
        />
        <LevelRange
          draft={levels}
          testId="spell-wants"
          onChange={(next) => {
            setLevels(next)
            const range = levelRangeOf(next)
            if (range !== null) setSpellOfferPrefs({ minLevel: range.minLevel, maxLevel: range.maxLevel })
          }}
        />
      </Stack>
      <Tick label="Exclude spells I already own or have scribed" checked={prefs.missingOnly} testId="spell-wants-missing" onChange={(missingOnly) => { setSpellOfferPrefs({ missingOnly }) }} />
      <Tick label="Include offers in ordinary chat: WTS, selling, free, anyone need" checked={prefs.chat} testId="spell-wants-chat" onChange={(chat) => { setSpellOfferPrefs({ chat }) }} />
      <Tick label="Write it in the Event log" checked={prefs.log} testId="spell-wants-log" onChange={(log) => { setSpellOfferPrefs({ log }) }} />
      <Tick
        label={alert === null ? 'Alert me too (you deleted this alert on the Alerts tab)' : 'Alert me too (its sound and banner are on the Alerts tab)'}
        checked={alert?.enabled === true}
        disabled={!alert}
        testId="spell-wants-alert"
        onChange={(enabled) => {
          if (alert) void window.eq.saveAlert({ ...alert, enabled }).then(refreshAlertStore)
        }}
      />
    </Stack>
  )
}
