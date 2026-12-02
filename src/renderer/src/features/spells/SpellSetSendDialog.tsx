// spells/SpellSetSendDialog.tsx - "SEND TO GAME" FOR THE STAGED SPELL SETS (fork #13, P2, beta).
//
// The button on the unsent bar (SpellSetSendBar.tsx), on the Saved Set Workbench and the Suggested
// pane alike. One confirm over the review of what changes (sets added, deleted, renamed, gems
// changed), then main/spellSetSend.ts does the write and every guard (game closed, a copy kept first,
// the file unchanged since it was loaded, the read back). The answer goes back to the bar: after a
// good write, that the game must be fully quit and started again (it reads the file only at a start).

import { type JSX, useState } from 'react'
import { Alert, Box, Button } from '@mui/material'
import { changeText, setsToWrite, type SpellSetWriteResult } from '@shared/spellSetsEdit'
import { Confirm, Line } from '../macros/GameFileSend'
import type { SpellSetEditor } from './useSpellSetEditor'

export default function SpellSetSendDialog({ editor, onDone }: { editor: SpellSetEditor; onDone: (r: SpellSetWriteResult) => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { file, changes, problems } = editor
  const send = (): void => {
    setBusy(true)
    void window.eq.spellSetSend(file.file, setsToWrite(editor.sets), file.stamp ?? '').then((r) => {
      setBusy(false)
      onDone(r)
    })
  }
  return (
    <>
      <Button
        size="small"
        variant="contained"
        disabled={busy || changes.length === 0 || problems.length > 0}
        onClick={() => setOpen(true)}
        data-testid="spell-set-edit-send"
      >
        Send to game
      </Button>
      <Confirm
        open={open}
        title={`Send ${String(changes.length)} change${changes.length === 1 ? '' : 's'} to ${file.character}'s file?`}
        action="Send"
        testid="spell-set-edit-send"
        wide
        onClose={() => setOpen(false)}
        onConfirm={send}
      >
        <Box sx={{ maxHeight: 260, overflow: 'auto' }}>
          {changes.map((c, i) => (
            <Line key={i}>{changeText(c, editor.nameOf)}</Line>
          ))}
        </Box>
        <Alert severity="info">
          EverQuest must be fully closed, the launcher too. The app keeps a copy of the file first. The
          game reads the new sets the next time it starts. Beta: not yet tried in game.
        </Alert>
      </Confirm>
    </>
  )
}
