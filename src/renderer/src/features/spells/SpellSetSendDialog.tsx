// spells/SpellSetSendDialog.tsx - "SEND TO GAME FILE" FOR THE SPELL SET EDITOR (fork #13, P2, beta).
//
// One confirm over the review of what changes (sets added, deleted, renamed, gems changed), then
// main/spellSetSend.ts does the write and every guard (game closed, a copy kept first, the file
// unchanged since it was loaded, the read back). The answer is said in words: after a good write,
// that the game must be fully quit and started again (it reads the file only at a start).

import { type JSX, useState } from 'react'
import { Alert, Box, Button, Typography } from '@mui/material'
import { changeText, problemText, setsToWrite, writeResultText, type SpellSetWriteResult } from '@shared/spellSetsEdit'
import { Confirm, Line } from '../macros/GameFileSend'
import type { SpellSetEditor } from './useSpellSetEditor'

export default function SpellSetSendDialog({ editor, onSent }: { editor: SpellSetEditor; onSent: (said: string) => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SpellSetWriteResult | null>(null)
  const { file, changes, problems } = editor
  const send = (): void => {
    setBusy(true)
    void window.eq.spellSetSend(file.file, setsToWrite(editor.sets), file.stamp ?? '').then((r) => {
      setBusy(false)
      if (r.ok) onSent(writeResultText(r))
      else setResult(r)
    })
  }
  return (
    <Box>
      <Button
        size="small"
        variant="contained"
        disabled={busy || changes.length === 0 || problems.length > 0}
        onClick={() => setOpen(true)}
        data-testid="spell-set-edit-send"
      >
        Send to game file
      </Button>
      {problems.length > 0 && (
        <Alert severity="warning" sx={{ mt: 1 }} data-testid="spell-set-edit-problems">
          {problems.map((p) => (
            <Typography key={`${p.kind}|${p.name}`} variant="body2">
              {problemText(p)}
            </Typography>
          ))}
        </Alert>
      )}
      {result !== null && (
        <Alert severity={result.ok ? 'success' : 'warning'} sx={{ mt: 1 }} onClose={() => setResult(null)} data-testid="spell-set-edit-result">
          {writeResultText(result)}
        </Alert>
      )}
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
    </Box>
  )
}
