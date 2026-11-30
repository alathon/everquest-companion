// spells/SavedSpellSets.tsx - THE GAME'S SAVED SPELL SETS, READ ONLY (fork #13, P0).
//
// "I have way too many spell sets saved, and often I save over important spell sets by accident"
// (fork #13). This pane lists a character file's sets as the game stores them (`[SpellLoadouts]`,
// measured 2026-11-29), the spells by name, and the sets that hold the same spells or nearly.
// It writes nothing to the game: the file is read fresh each time the pane opens. The app's own
// dated copies of the file (SpellSetBackups.tsx) can be listed and one drawn here instead.
//
// The parsing and the likeness rule are src/shared/spellSetsFile.ts (node-tested); this maps.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import { copyNameLabel, diffSets, type SpellSetBackupView } from '@shared/spellSetBackups'
import { similarSets, spellSetRows, type SavedSpellSet, type SpellSetFile, type SpellSetFiles } from '@shared/spellSetsFile'
import { useModule } from '../../lib/useModule'
import SpellSetBackups from './SpellSetBackups'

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

/** The banner over a copy's sets: which copy, and how it differs from the game file now. */
function CopyBanner({ view, now, onBack }: { view: SpellSetBackupView; now: readonly SavedSpellSet[]; onBack: () => void }): JSX.Element {
  const diff = diffSets(now, view.sets)
  const label = copyNameLabel(view.name)
  const parts: string[] = []
  if (diff.changed.length > 0) parts.push(`changed since: ${diff.changed.join(', ')}`)
  if (diff.onlyInCopy.length > 0) parts.push(`only in this copy: ${diff.onlyInCopy.join(', ')}`)
  if (diff.onlyNow.length > 0) parts.push(`not in this copy: ${diff.onlyNow.join(', ')}`)
  return (
    <Alert
      severity="info"
      data-testid="spell-sets-viewing-copy"
      sx={{ mb: 1 }}
      action={
        <Button size="small" onClick={onBack} data-testid="spell-sets-back-to-game">
          Back to the game file
        </Button>
      }
    >
      <Typography variant="body2">{`Showing the app's copy of ${label}, not the game file.`}</Typography>
      <Typography variant="body2">
        {parts.length === 0 ? 'Its sets are the same as the game file now.' : `Against the game file now: ${parts.join('; ')}.`}
      </Typography>
    </Alert>
  )
}

/** The app's copies of the file, the banner over an opened copy, and the no-names warning. */
function Copies({
  file,
  copy,
  setCopy,
  namesAvailable
}: {
  file: SpellSetFile
  copy: SpellSetBackupView | null
  setCopy: (view: SpellSetBackupView | null) => void
  namesAvailable: boolean
}): JSX.Element {
  return (
    <>
      <SpellSetBackups file={file.file} viewing={copy?.name ?? null} onView={setCopy} />
      {copy !== null && <CopyBanner view={copy} now={file.sets} onBack={() => setCopy(null)} />}
      {!namesAvailable && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Your EverQuest spell file could not be read, so spells show as numbers.
        </Alert>
      )}
    </>
  )
}

/**
 * The sets the pane draws: the game file's, or a copy opened from the list in its place (with the
 * copy's own names). A copy belongs to one file: another file shown (picked, or the player's own
 * once known) drops it.
 */
function useShownSets(file: SpellSetFile | undefined, reply: SpellSetFiles | null) {
  const [copy, setCopy] = useState<SpellSetBackupView | null>(null)
  const fileName = file?.file
  useEffect(() => {
    setCopy(null)
  }, [fileName])
  const shown = useMemo(() => (file === undefined || copy === null ? file : { ...file, sets: copy.sets }), [file, copy])
  const rows = useMemo(
    () => (shown === undefined ? [] : spellSetRows(shown, copy?.names ?? reply?.names ?? {})),
    [shown, copy, reply]
  )
  const pairs = useMemo(() => (shown === undefined ? [] : similarSets(shown.sets)), [shown])
  return { copy, setCopy, rows, pairs }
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
  const { copy, setCopy, rows, pairs } = useShownSets(file, reply)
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
        The app only reads this file and never changes it; it keeps its own dated copies in its own folder.
        The game keeps up to 60 sets.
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
      <Copies file={file} copy={copy} setCopy={setCopy} namesAvailable={copy?.namesAvailable ?? reply.namesAvailable} />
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
