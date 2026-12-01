// spells/SpellSetRestore.tsx - "RESTORE THIS COPY" ON ONE OF THE APP'S COPIES (fork #13, P2, beta).
//
// Puts the copy's spell sets back into the game file, every other section as the file holds it now.
// One confirm; main/spellSetSend.ts holds the guards (game closed, a copy of the file now kept first,
// the file unchanged since the pane read it). A refusal is said here; a good write goes to the pane.

import { type JSX, useState } from 'react'
import { Alert, Button } from '@mui/material'
import { restoreResultText, type SpellSetWriteResult } from '@shared/spellSetsEdit'
import { Confirm, Line } from '../macros/GameFileSend'

interface RestoreProps {
  file: string
  copy: string
  label: string
  /** The game file's stamp as the pane read it. */
  stamp: string
  onRestored: (said: string) => void
}

export default function SpellSetRestore({ file, copy, label, stamp, onRestored }: RestoreProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<SpellSetWriteResult | null>(null)
  const restore = (): void => {
    setBusy(true)
    void window.eq.spellSetRestore(file, copy, stamp).then((r) => {
      setBusy(false)
      if (r.ok) onRestored(restoreResultText(r))
      else setRefused(r)
    })
  }
  return (
    <>
      <Button size="small" disabled={busy || stamp === ''} onClick={() => setOpen(true)} data-testid="spell-sets-restore">
        Restore this copy
      </Button>
      {refused !== null && (
        <Alert severity="warning" onClose={() => setRefused(null)} data-testid="spell-sets-restore-refused">
          {restoreResultText(refused)}
        </Alert>
      )}
      <Confirm
        open={open}
        title="Put this copy's spell sets back?"
        action="Restore"
        testid="spell-sets-restore"
        onClose={() => setOpen(false)}
        onConfirm={restore}
      >
        <Line>{`The game file's spell sets become the ones in the copy of ${label}. Macros and hotbars stay as they are now.`}</Line>
        <Line>EverQuest must be fully closed. The app keeps a copy of the file as it is now first, so this can be undone.</Line>
      </Confirm>
    </>
  )
}
