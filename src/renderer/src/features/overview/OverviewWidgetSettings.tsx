// OverviewWidgetSettings — the dialog behind an added widget's gear: its own settings, held as a
// draft and saved on Save (typing a search must not write the settings store per keystroke), and
// Remove, which takes the widget and its settings off the page for good (a second press confirms).

import type { JSX } from 'react'
import { useState } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { overviewEntryLabel, type OverviewAddedEntry } from '@shared/overviewLayout'
import { BazaarSearchForm } from './BazaarSearchForm'
import { RespawnPickForm } from './RespawnPickForm'
import { LootSearchForm } from './LootSearchForm'
import { FactionPickForm } from './FactionPickForm'

interface Props {
  entry: OverviewAddedEntry
  onSave: (settings: OverviewAddedEntry['settings']) => void
  onRemove: () => void
  onClose: () => void
}

/** The form for this entry's type, over the draft. */
function SettingsForm({ draft, setDraft }: { draft: OverviewAddedEntry; setDraft: (d: OverviewAddedEntry) => void }): JSX.Element {
  switch (draft.type) {
    case 'bazaar':
      return <BazaarSearchForm value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />
    case 'timers':
      return <RespawnPickForm value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />
    case 'loot':
      return <LootSearchForm value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />
    case 'factions':
      return <FactionPickForm value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} />
  }
}

function SettingsBody({ entry, onSave, onRemove, onClose }: Props): JSX.Element {
  const [draft, setDraft] = useState<OverviewAddedEntry>(entry)
  const [confirmRemove, setConfirmRemove] = useState(false)
  return (
    <>
      <DialogTitle sx={{ pb: 1 }}>{overviewEntryLabel(draft)}</DialogTitle>
      <DialogContent dividers>
        <SettingsForm draft={draft} setDraft={setDraft} />
      </DialogContent>
      <DialogActions>
        <Button
          color="warning"
          data-testid="overview-widget-remove"
          onClick={() => {
            if (confirmRemove) onRemove()
            else setConfirmRemove(true)
          }}
        >
          {confirmRemove ? 'Press again to remove' : 'Remove widget'}
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button data-testid="overview-widget-cancel" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          data-testid="overview-widget-save"
          onClick={() => {
            onSave(draft.settings)
          }}
        >
          Save
        </Button>
      </DialogActions>
    </>
  )
}

export function OverviewWidgetSettings({ entry, ...rest }: Omit<Props, 'entry'> & { entry: OverviewAddedEntry | null }): JSX.Element {
  return (
    <Dialog open={entry !== null} onClose={rest.onClose} maxWidth="xs" fullWidth data-testid="overview-widget-settings">
      {/* Keyed by the widget, so a draft never carries over from the last one opened. */}
      {entry !== null && <SettingsBody key={entry.id} entry={entry} {...rest} />}
    </Dialog>
  )
}
