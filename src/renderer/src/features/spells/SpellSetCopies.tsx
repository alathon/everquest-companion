// spells/SpellSetCopies.tsx - "COPIES" ON THE SAVED SET WORKBENCH (fork #13).
//
// "often I save over important spell sets by accident" (fork #13). Out of the way in one dialog, as
// the owner's pick of design B has it: Back up sets, the app's dated copies of the file (each one
// viewed against the file now, or restored: SpellSetBackups.tsx, SpellSetRestore.tsx, unchanged), and
// Copy as text. A restore writes at once, behind its own confirm and main's guards, as before.

import { type JSX, useState } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { copyNameLabel, diffSets, type SpellSetBackupView } from '@shared/spellSetBackups'
import { spellSetRows, type SavedSpellSet, type SpellSetFile } from '@shared/spellSetsFile'
import SpellSetBackups from './SpellSetBackups'

/** The banner over a copy's sets: which copy, and how it differs from the game file now. */
function CopyBanner({ view, now, onBack }: { view: SpellSetBackupView; now: readonly SavedSpellSet[]; onBack: () => void }): JSX.Element {
  const diff = diffSets(now, view.sets)
  const parts: string[] = []
  if (diff.changed.length > 0) parts.push(`changed since: ${diff.changed.join(', ')}`)
  if (diff.onlyInCopy.length > 0) parts.push(`only in this copy: ${diff.onlyInCopy.join(', ')}`)
  if (diff.onlyNow.length > 0) parts.push(`not in this copy: ${diff.onlyNow.join(', ')}`)
  return (
    <Alert
      severity="info"
      data-testid="spell-sets-viewing-copy"
      sx={{ mt: 1 }}
      action={
        <Button size="small" onClick={onBack} data-testid="spell-sets-back-to-game">
          Close copy
        </Button>
      }
    >
      <Typography variant="body2">{`The app's copy of ${copyNameLabel(view.name)}.`}</Typography>
      <Typography variant="body2">
        {parts.length === 0 ? 'Its sets are the same as the game file now.' : `Against the game file now: ${parts.join('; ')}.`}
      </Typography>
    </Alert>
  )
}

/** A copy's sets, one line each. */
function CopySets({ file, view }: { file: SpellSetFile; view: SpellSetBackupView }): JSX.Element {
  const rows = spellSetRows({ ...file, sets: view.sets }, view.names)
  return (
    <Box sx={{ mt: 0.5, maxHeight: 220, overflow: 'auto' }} data-testid="spell-sets-copy-sets">
      {rows.map((r) => (
        <Typography key={r.slot} variant="body2" data-testid="spell-sets-set-in-copy" data-set={r.name}>
          <b>{r.name}</b>
          {`: ${r.spells.length === 0 ? 'no spells' : r.spells.join(', ')}`}
        </Typography>
      ))}
    </Box>
  )
}

interface CopiesProps {
  file: SpellSetFile
  /** The file's sets as text, for Copy as text. */
  text: string
  onRestored: (said: string) => void
}

export default function SpellSetCopies({ file, text, onRestored }: CopiesProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<SpellSetBackupView | null>(null)
  return (
    <>
      <Button size="small" onClick={() => setOpen(true)} data-testid="spell-sets-copies">
        Copies
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md" data-testid="spell-sets-copies-dialog">
        <DialogTitle>{`Copies of ${file.character}'s spell sets`}</DialogTitle>
        <DialogContent>
          <SpellSetBackups file={file.file} stamp={file.stamp ?? ''} viewing={view?.name ?? null} onView={setView} onRestored={onRestored} />
          {view !== null && (
            <>
              <CopyBanner view={view} now={file.sets} onBack={() => setView(null)} />
              <CopySets file={file} view={view} />
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button size="small" data-testid="spell-sets-copy" onClick={() => void navigator.clipboard.writeText(text)}>
            Copy as text
          </Button>
          <Button size="small" variant="contained" onClick={() => setOpen(false)} data-testid="spell-sets-copies-close">
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
