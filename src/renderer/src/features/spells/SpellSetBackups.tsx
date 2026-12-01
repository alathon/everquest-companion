// spells/SpellSetBackups.tsx - THE APP'S COPIES OF A CHARACTER FILE'S SPELL SETS (fork #13).
//
// "often I save over important spell sets by accident" (fork #13). The app keeps dated copies of
// the file in its own folder (never the game folder): one each time the pane reads a file whose
// sets changed, and one on "Back up sets". This lists the picked file's copies and opens one; the
// Saved spell sets pane then draws that copy's sets. "Restore this copy" (SpellSetRestore.tsx, beta)
// puts a copy's sets back into the game file.
//
// The rules are src/shared/spellSetBackups.ts (node-tested); main is main/spellSetBackups.ts.

import { type JSX, useCallback, useEffect, useState } from 'react'
import { Box, Button, Collapse, Stack, Typography } from '@mui/material'
import {
  backupLabel,
  type SpellSetBackupList,
  type SpellSetBackupResult,
  type SpellSetBackupView
} from '@shared/spellSetBackups'
import SpellSetRestore from './SpellSetRestore'

/** What "Back up sets" did, in words. */
function resultText(r: SpellSetBackupResult): string {
  switch (r.done) {
    case 'made':
      return r.kind === 'original' ? 'First copy kept. It is never removed.' : 'Copy kept.'
    case 'unchanged':
    case 'too-soon':
      return 'Your sets have not changed since the newest copy, so no new copy was needed.'
    case 'no-sets':
      return 'This file holds no spell sets.'
    case 'failed':
      return r.reason === 'unreadable'
        ? 'The file could not be read from the game folder. Try again in a moment.'
        : 'The copy could not be made.'
  }
}

export default function SpellSetBackups({
  file,
  stamp,
  viewing,
  onView,
  onRestored
}: {
  file: string
  /** The game file's stamp as the pane read it: a restore is refused when the file changed since. */
  stamp: string
  /** The copy the pane is showing, or null for the game file. */
  viewing: string | null
  onView: (view: SpellSetBackupView | null) => void
  onRestored: (said: string) => void
}): JSX.Element {
  const [list, setList] = useState<SpellSetBackupList | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const reload = useCallback(() => {
    let live = true
    void window.eq.spellSetBackups(file).then((r) => {
      if (live) setList(r)
    })
    return () => {
      live = false
    }
  }, [file])
  useEffect(() => {
    setSaid(null)
  }, [file])
  // Listed again when the file changes, and after a restore: the write moves the stamp and kept a
  // copy of the file first, the copy that undoes it (found by tests/e2e/spell-sets.e2e.mts).
  useEffect(() => reload(), [reload, stamp])
  const backUp = (): void => {
    setBusy(true)
    void window.eq.spellSetBackupNow(file).then((r) => {
      setBusy(false)
      setSaid(resultText(r))
      reload()
    })
  }
  const view = (name: string): void => {
    void window.eq.spellSetBackupView(file, name).then((v) => {
      if (v === null) setSaid('That copy could not be read.')
      onView(v)
    })
  }
  const entries = list?.entries ?? []
  const newest = entries.at(0)
  return (
    <Box data-testid="spell-sets-backups" sx={{ mb: 1 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Button size="small" variant="outlined" disabled={busy} onClick={backUp} data-testid="spell-sets-backup-now">
          Back up sets
        </Button>
        <Button size="small" disabled={entries.length === 0} onClick={() => setOpen((o) => !o)} data-testid="spell-sets-backups-toggle">
          {open ? 'Hide copies' : `Copies (${String(entries.length)})`}
        </Button>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {newest === undefined
            ? 'No copy kept yet.'
            : `Newest copy: ${backupLabel(newest)}. A copy is kept by itself whenever your sets change.`}
        </Typography>
      </Stack>
      {said !== null && (
        <Typography variant="body2" data-testid="spell-sets-backup-said" sx={{ mt: 0.5 }}>
          {said}
        </Typography>
      )}
      <Collapse in={open} unmountOnExit>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.5 }}>
          {`The app keeps these copies in its own folder, never in the game folder: the first copy for good, and the newest ${String(list?.kept ?? 0)} after it.`}
        </Typography>
        <Stack spacing={0.25} sx={{ mt: 0.5 }}>
          {entries.map((b) => (
            <Stack key={b.name} direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="spell-sets-backup" data-copy={b.name}>
              <Typography variant="body2" sx={{ minWidth: 260, fontWeight: b.name === viewing ? 600 : 400 }}>
                {backupLabel(b)}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 70 }}>
                {b.setCount === null ? 'unreadable' : `${String(b.setCount)} sets`}
              </Typography>
              <Button size="small" disabled={b.setCount === null || b.name === viewing} onClick={() => view(b.name)}>
                {b.name === viewing ? 'Showing' : 'View'}
              </Button>
              {b.setCount !== null && (
                <SpellSetRestore file={file} copy={b.name} label={backupLabel(b)} stamp={stamp} onRestored={onRestored} />
              )}
            </Stack>
          ))}
        </Stack>
      </Collapse>
    </Box>
  )
}
