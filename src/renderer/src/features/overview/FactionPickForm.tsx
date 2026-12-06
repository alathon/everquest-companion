// FactionPickForm — a "Factions" widget's settings: its name and which factions it follows. The
// choices are the factions in this character's faction file (the Factions tab's rows); a search box
// narrows a long list, and ticked ones always stay listed.

import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import { Box, Checkbox, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import { factionPickChoices, factionPickLabel, toggleFactionPick, type FactionSavedPick } from '@shared/factionSavedPick'
import { useFactionData } from '../factions/useFactionRows'
import { GameCommand } from '../../lib/GameCommand'

interface Props {
  value: FactionSavedPick
  onChange: (next: FactionSavedPick) => void
}

export function FactionPickForm({ value, onChange }: Props): JSX.Element {
  const { rows } = useFactionData()
  const [search, setSearch] = useState('')
  const choices = useMemo(() => factionPickChoices(rows ?? [], value.factions, search), [rows, value.factions, search])
  const picked = new Set(value.factions)
  return (
    <Stack spacing={1.5} sx={{ pt: 0.5 }} data-testid="overview-factions-form">
      <TextField
        size="small"
        label="Name"
        placeholder={factionPickLabel({ ...value, title: '' })}
        value={value.title}
        onChange={(e) => onChange({ ...value, title: e.target.value })}
        slotProps={{ htmlInput: { maxLength: 40 } }}
      />
      {rows === null ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          No faction file yet - type <GameCommand cmd="/outputfile faction" /> in game, then pick here.
        </Typography>
      ) : (
        <>
          <TextField size="small" label="Find a faction" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {`Tick the factions to follow (${String(value.factions.length)} picked).`}
          </Typography>
          <Box sx={{ maxHeight: 260, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
            {choices.map((c) => (
              <FormControlLabel
                key={c.key}
                control={<Checkbox size="small" checked={picked.has(c.key)} onChange={(_e, on) => onChange(toggleFactionPick(value, c.key, on))} />}
                label={c.name}
                data-testid="overview-factions-pick"
              />
            ))}
          </Box>
        </>
      )}
    </Stack>
  )
}
