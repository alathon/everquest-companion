// quests/QuestStartOver.tsx — "Start over" for one quest (a repeatable quest, or one begun again): the
// app's confirm (title, one paragraph, Cancel and a contained error-coloured confirm, as
// timers/ClearAllClocks.tsx), then main stores a since-time for the page and clears its ticks. Hand-ins
// before that time stop counting for the quest's steps.

import { type JSX, useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton } from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'

export interface QuestStartOverProps {
  /** the quest's display name */
  name: string
  disabled?: boolean
  /** an icon button (a plan chip) instead of a text button */
  compact?: boolean
  onConfirm: () => void
}

export function QuestStartOver({ name, disabled = false, compact = false, onConfirm }: QuestStartOverProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const label = `Start ${name} over`
  return (
    <>
      {compact ? (
        <IconButton size="small" disabled={disabled} onClick={() => setOpen(true)} aria-label={label} title="Start this quest over: older hand-ins stop counting" data-testid="quest-start-over" sx={{ width: 22, height: 22 }}>
          <RestartAltIcon sx={{ fontSize: 14 }} />
        </IconButton>
      ) : (
        <Button variant="outlined" color="inherit" size="small" disabled={disabled} onClick={() => setOpen(true)} title="Start this quest over: older hand-ins stop counting" data-testid="quest-start-over">
          Start over
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth data-testid="quest-start-over-dialog">
        <DialogTitle>{label}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Hand-ins your log saw before now stop counting for this quest, and your ticks on its steps are cleared. Items you hold still count.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} data-testid="quest-start-over-cancel">
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            data-testid="quest-start-over-confirm"
            onClick={() => {
              onConfirm()
              setOpen(false)
            }}
          >
            Start over
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
