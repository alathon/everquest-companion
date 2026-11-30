// spells/SavedSpellSets.tsx - THE GAME'S SAVED SPELL SETS, READ ONLY (fork #13, P0).
//
// "I have way too many spell sets saved, and often I save over important spell sets by accident"
// (fork #13). This pane lists a character file's sets as the game stores them (`[SpellLoadouts]`,
// measured 2026-11-29), the spells by name, and the sets that hold the same spells or nearly.
// It writes nothing: the file is read fresh each time the pane opens.
//
// The parsing and the likeness rule are src/shared/spellSetsFile.ts (node-tested); this maps.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import { similarSets, spellSetRows, type SpellSetFiles } from '@shared/spellSetsFile'
import { useModule } from '../../lib/useModule'

/** The likeness pairs as one line each, closest first. */
function Likeness({ pairs }: { pairs: ReturnType<typeof similarSets> }): JSX.Element | null {
  if (pairs.length === 0) return null
  return (
    <Alert severity="info" data-testid="spell-sets-similar" sx={{ mb: 1 }}>
      {pairs.map((p) => (
        <Typography key={`${p.a}|${p.b}`} variant="body2">
          {p.apart === 0
            ? `"${p.a}" and "${p.b}" hold the same spells.`
            : `"${p.a}" and "${p.b}" are ${String(p.apart)} spell${p.apart === 1 ? '' : 's'} apart.`}
        </Typography>
      ))}
    </Alert>
  )
}

export default function SavedSpellSets(): JSX.Element {
  const [reply, setReply] = useState<SpellSetFiles | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const me = useModule<CharacterSnap>('character')?.character?.name?.toLowerCase()
  useEffect(() => {
    let live = true
    void window.eq.spellSetFiles().then((r) => {
      if (live) setReply(r)
    })
    return () => {
      live = false
    }
  }, [])
  const files = reply?.files ?? []
  // The player's own character first, until another file is picked.
  const file =
    files.find((f) => f.file === picked) ?? files.find((f) => f.character.toLowerCase() === me) ?? files.at(0)
  const rows = useMemo(() => (file === undefined ? [] : spellSetRows(file, reply?.names ?? {})), [file, reply])
  const pairs = useMemo(() => (file === undefined ? [] : similarSets(file.sets)), [file])
  if (reply === null) return <Typography variant="body2">Reading the game folder...</Typography>
  if (file === undefined) {
    return (
      <Alert severity="info" data-testid="spell-sets-none">
        {reply.reason === 'no-log'
          ? 'The game folder is found through your log. Once a log is attached, your saved spell sets show here.'
          : 'No character file in the game folder holds a saved spell set.'}
      </Alert>
    )
  }
  const text = rows.map((r) => `${r.name}: ${r.spells.join(', ')}`).join('\n')
  return (
    <Box data-testid="spell-sets-view">
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        The spell sets the game has saved for this character, read from its file in the game folder.
        The app only reads this file and never changes it. The game keeps up to 60 sets.
      </Typography>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
        <TextField
          select
          size="small"
          label="Character file"
          value={file.file}
          onChange={(e) => setPicked(e.target.value)}
          sx={{ minWidth: 280 }}
          slotProps={{ htmlInput: { 'data-testid': 'spell-sets-file' } }}
        >
          {files.map((f) => (
            <MenuItem key={f.file} value={f.file}>
              {`${f.character} (${f.server}), loadout ${String(f.loadout)}: ${String(f.sets.length)} sets`}
            </MenuItem>
          ))}
        </TextField>
        <Button size="small" data-testid="spell-sets-copy" onClick={() => void navigator.clipboard.writeText(text)}>
          Copy as text
        </Button>
      </Stack>
      {!reply.namesAvailable && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Your EverQuest spell file could not be read, so spells show as numbers.
        </Alert>
      )}
      <Likeness pairs={pairs} />
      <Stack spacing={0.75}>
        {rows.map((r) => (
          <Box key={r.slot} data-testid="spell-sets-set" data-set={r.name}>
            <Typography variant="body1" sx={{ fontWeight: 600 }}>
              {r.name}
              <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 1 }}>
                {`${String(r.spells.length)} spells`}
              </Typography>
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {r.spells.length === 0 ? 'no spells' : r.spells.join(', ')}
            </Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  )
}
