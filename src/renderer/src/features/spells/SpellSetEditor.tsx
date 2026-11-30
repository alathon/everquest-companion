// spells/SpellSetEditor.tsx - THE SPELL SET EDITOR, BETA (fork #13, P2).
//
// "Is it possible to add a spell set editor? The current system is so clunky, I have way too many
// spell sets saved" (fork #13); the owner's go, 2026-11-30: "get issue 13 done". A working copy of
// one character file's sets: rename, delete (duplicates offered first), new, copy in from any
// character file, fill from the Suggested set, and each set's gems (SpellSetGems.tsx). Nothing
// reaches the game until "Send to game file" (SpellSetSendDialog.tsx).
//
// Every edit, check and review line is src/shared/spellSetsEdit.ts (node-tested); this maps.

import { type JSX, useMemo, useState } from 'react'
import { Alert, Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { addSet, copySources, deleteSets, draftKeyByName, draftsAsSets, renameSet, type SpellSetDraft } from '@shared/spellSetsEdit'
import { similarSets, SPELL_SET_SLOTS, type SpellSetFile } from '@shared/spellSetsFile'
import SpellSetFill from './SpellSetFill'
import SpellSetGems from './SpellSetGems'
import SpellSetSendDialog from './SpellSetSendDialog'
import { type SpellSetEditor as Editor, useSpellSetEditor } from './useSpellSetEditor'

/** Sets that hold the same spells or nearly, each pair with a Delete for its second set. */
function Duplicates({ editor }: { editor: Editor }): JSX.Element | null {
  const pairs = useMemo(() => similarSets(draftsAsSets(editor.sets)), [editor.sets])
  if (pairs.length === 0) return null
  return (
    <Alert severity="info" sx={{ mb: 1 }} data-testid="spell-set-edit-similar">
      {pairs.map((p) => {
        const key = draftKeyByName(editor.sets, p.b)
        return (
          <Stack key={`${p.a}|${p.b}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2">
              {p.apart === 0 ? `"${p.a}" and "${p.b}" hold the same spells.` : `"${p.a}" and "${p.b}" are ${String(p.apart)} apart.`}
            </Typography>
            {key !== null && (
              <Button size="small" onClick={() => editor.edit((s) => deleteSets(s, [key]))} data-testid="spell-set-edit-delete-similar">
                {`Delete "${p.b}"`}
              </Button>
            )}
          </Stack>
        )
      })}
    </Alert>
  )
}

/** One set: its name, its spell count, open its gems, delete. */
function SetRow({ editor, set, classes }: { editor: Editor; set: SpellSetDraft; classes: readonly ClassAbbr[] }): JSX.Element {
  const [open, setOpen] = useState(false)
  const spells = set.gems.reduce<number>((n, g) => (g === null ? n : n + 1), 0)
  return (
    <Box data-testid="spell-set-edit-set" data-set={set.name}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <TextField
          size="small"
          value={set.name}
          onChange={(e) => editor.edit((s) => renameSet(s, set.key, e.target.value))}
          slotProps={{ htmlInput: { 'aria-label': 'Set name', 'data-testid': 'spell-set-edit-name' } }}
          sx={{ minWidth: 260 }}
        />
        <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 60 }}>
          {`${String(spells)} spells`}
        </Typography>
        <Button size="small" onClick={() => setOpen((o) => !o)} data-testid="spell-set-edit-open">
          {open ? 'Hide gems' : 'Gems'}
        </Button>
        <Button size="small" color="warning" onClick={() => editor.edit((s) => deleteSets(s, [set.key]))} data-testid="spell-set-edit-delete">
          Delete
        </Button>
      </Stack>
      {open && <SpellSetGems editor={editor} set={set} classes={classes} />}
    </Box>
  )
}

/** New set, copy one in, fill from the Suggested set. */
function Toolbar({ editor, files, classes }: { editor: Editor; files: readonly SpellSetFile[]; classes: readonly ClassAbbr[] }): JSX.Element {
  const [filling, setFilling] = useState(false)
  const sources = useMemo(() => copySources(files, editor.file.file), [files, editor.file.file])
  const full = editor.sets.length >= SPELL_SET_SLOTS
  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        <Button size="small" variant="outlined" disabled={full} onClick={() => editor.edit((s) => addSet(s, 'New set'))} data-testid="spell-set-edit-new">
          New set
        </Button>
        <TextField
          select
          size="small"
          label="Copy a set in"
          value=""
          disabled={full || sources.length === 0}
          onChange={(e) => {
            const src = sources.find((c) => c.key === e.target.value)
            if (src !== undefined) editor.edit((s) => addSet(s, src.set.name, src.set.gems))
          }}
          sx={{ minWidth: 260 }}
          slotProps={{ htmlInput: { 'data-testid': 'spell-set-edit-copy' } }}
        >
          {sources.map((c) => (
            <MenuItem key={c.key} value={c.key}>
              {c.label}
            </MenuItem>
          ))}
        </TextField>
        <Button size="small" onClick={() => setFilling((f) => !f)} data-testid="spell-set-edit-fill-open">
          Fill from Suggested set
        </Button>
        <Typography variant="caption" sx={{ color: full ? 'warning.main' : 'text.secondary' }}>
          {`${String(editor.sets.length)} of ${String(SPELL_SET_SLOTS)} sets`}
        </Typography>
      </Stack>
      {filling && <SpellSetFill editor={editor} classes={classes} onClose={() => setFilling(false)} />}
    </>
  )
}

interface EditorProps {
  file: SpellSetFile
  files: readonly SpellSetFile[]
  names: Readonly<Record<string, string>>
  classes: readonly ClassAbbr[]
  onClose: () => void
  onSent: (said: string) => void
}

export default function SpellSetEditor({ file, files, names, classes, onClose, onSent }: EditorProps): JSX.Element {
  const editor = useSpellSetEditor(file, names)
  return (
    <Box data-testid="spell-set-editor">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography variant="h6">{`Edit ${file.character}'s spell sets`}</Typography>
        <Chip size="small" color="warning" variant="outlined" label="beta" />
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        Your changes stay in the app until you send them. Quit EverQuest fully before sending; the
        game reads this file only when it starts.
      </Typography>
      <Toolbar editor={editor} files={files} classes={classes} />
      <Duplicates editor={editor} />
      <Stack spacing={0.5} sx={{ mb: 1 }}>
        {editor.sets.map((s) => (
          <SetRow key={s.key} editor={editor} set={s} classes={classes} />
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <SpellSetSendDialog editor={editor} onSent={onSent} />
        <Button size="small" onClick={onClose} data-testid="spell-set-edit-close">
          {editor.changes.length === 0 ? 'Close' : 'Discard changes'}
        </Button>
        <Typography variant="caption" sx={{ color: 'text.secondary', pt: 0.75 }}>
          {editor.changes.length === 0 ? 'No changes yet.' : `${String(editor.changes.length)} sets changed.`}
        </Typography>
      </Stack>
    </Box>
  )
}
