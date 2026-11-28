// OverviewCustomize — the "Customize" button and its checklist: every Overview card, on or off,
// in the order the page draws them (plan Phase 1). Every change is saved at once through
// `useOverviewLayout`; there is nothing to apply and nothing to cancel. Phase 2: an Add row for
// each widget a player can add more than once, and on each added widget's row its gear and Remove.

import type { JSX } from 'react'
import { useState } from 'react'
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  Typography
} from '@mui/material'
import TuneIcon from '@mui/icons-material/Tune'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import AddIcon from '@mui/icons-material/Add'
import SettingsIcon from '@mui/icons-material/Settings'
import DeleteIcon from '@mui/icons-material/Delete'
import {
  addOverviewWidget,
  isAddedEntry,
  isDefaultOverviewLayout,
  moveOverviewWidget,
  overviewAddedRoom,
  overviewEntryLabel,
  removeOverviewWidget,
  resetOverviewLayout,
  setOverviewWidgetOn,
  type OverviewLayout,
  type OverviewWidgetEntry
} from '@shared/overviewLayout'
import { OVERVIEW_ADDABLE, OVERVIEW_ADDABLE_TYPES } from '@shared/overviewAddable'
import { Tooltip } from '../../lib/Tooltip'

interface RowProps {
  entry: OverviewWidgetEntry
  first: boolean
  last: boolean
  layout: OverviewLayout
  onSave: (next: OverviewLayout) => void
  onEditSettings: (id: string) => void
}

/** An added widget's own two buttons: its settings, and Remove (its settings go with it). */
function AddedButtons({ entry, layout, onSave, onEditSettings }: Omit<RowProps, 'first' | 'last'>): JSX.Element {
  const label = overviewEntryLabel(entry)
  return (
    <>
      <IconButton size="small" aria-label={`${label} settings`} data-testid={`overview-customize-settings-${entry.id}`} onClick={() => onEditSettings(entry.id)}>
        <SettingsIcon fontSize="small" />
      </IconButton>
      <IconButton
        size="small"
        aria-label={`Remove ${label}`}
        data-testid={`overview-customize-remove-${entry.id}`}
        onClick={() => {
          onSave(removeOverviewWidget(layout, entry.id))
        }}
      >
        <DeleteIcon fontSize="small" />
      </IconButton>
    </>
  )
}

function WidgetRow({ entry, first, last, layout, onSave, onEditSettings }: RowProps): JSX.Element {
  const label = overviewEntryLabel(entry)
  const added = isAddedEntry(entry)
  return (
    <ListItem
      disableGutters
      data-testid={`overview-customize-row-${entry.id}`}
      secondaryAction={
        <>
          {added && <AddedButtons entry={entry} layout={layout} onSave={onSave} onEditSettings={onEditSettings} />}
          <IconButton
            size="small"
            aria-label={`Move ${label} up`}
            data-testid={`overview-customize-up-${entry.id}`}
            disabled={first}
            onClick={() => {
              onSave(moveOverviewWidget(layout, entry.id, -1))
            }}
          >
            <ArrowUpwardIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            aria-label={`Move ${label} down`}
            data-testid={`overview-customize-down-${entry.id}`}
            disabled={last}
            onClick={() => {
              onSave(moveOverviewWidget(layout, entry.id, 1))
            }}
          >
            <ArrowDownwardIcon fontSize="small" />
          </IconButton>
        </>
      }
      sx={{ py: 0, pr: added ? 19 : 10 }}
    >
      <Checkbox
        size="small"
        checked={entry.on}
        data-testid={`overview-customize-check-${entry.id}`}
        slotProps={{ input: { 'aria-label': label } }}
        onChange={(e) => {
          onSave(setOverviewWidgetOn(layout, entry.id, e.target.checked))
        }}
      />
      <Typography variant="body2" noWrap sx={{ minWidth: 0, color: entry.on ? 'text.primary' : 'text.secondary' }}>
        {label}
      </Typography>
    </ListItem>
  )
}

/** One button per widget type a player can add; the new widget opens its settings at once. */
function AddRow({ layout, onAdd }: { layout: OverviewLayout; onAdd: (next: OverviewLayout, id: string) => void }): JSX.Element {
  const full = overviewAddedRoom(layout) <= 0
  return (
    <Box sx={{ mt: 1 }}>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 0.5 }}>
        {full ? 'Overview holds as many added widgets as it can - remove one to add another.' : 'Add a widget with its own settings; add as many as you like.'}
      </Typography>
      {OVERVIEW_ADDABLE_TYPES.map((type) => (
        <Tooltip key={type} title={OVERVIEW_ADDABLE[type].hint}>
          <span>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              disabled={full}
              data-testid={`overview-add-${type}`}
              onClick={() => {
                const next = addOverviewWidget(layout, type)
                if (next.id !== null) onAdd(next.layout, next.id)
              }}
              sx={{ mr: 1, mb: 0.5 }}
            >
              {OVERVIEW_ADDABLE[type].label}
            </Button>
          </span>
        </Tooltip>
      ))}
    </Box>
  )
}

export function OverviewCustomize({
  layout,
  onSave,
  onEditSettings
}: {
  layout: OverviewLayout | null
  onSave: (next: OverviewLayout) => void
  onEditSettings: (id: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  // A widget's settings open over the page, not over this checklist.
  const editSettings = (id: string): void => {
    setOpen(false)
    onEditSettings(id)
  }
  return (
    <>
      <Tooltip title="Choose which cards Overview shows, their order, and add widgets.">
        <span>
          <Button
            size="small"
            data-testid="overview-customize"
            startIcon={<TuneIcon sx={{ fontSize: 16 }} />}
            disabled={layout === null}
            onClick={() => {
              setOpen(true)
            }}
            // The strip's own line box, so adding the button does not make the strip taller.
            sx={{ minWidth: 0, py: 0, px: 0.75, lineHeight: 1.4, flexShrink: 0, whiteSpace: 'nowrap' }}
          >
            Customize
          </Button>
        </span>
      </Tooltip>
      <Dialog
        open={open && layout !== null}
        onClose={() => {
          setOpen(false)
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Overview cards</DialogTitle>
        <DialogContent dividers>
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 0.5 }}>
            Saved at once, the same for every character on this computer.
          </Typography>
          <List dense disablePadding data-testid="overview-customize-list">
            {layout?.widgets.map((entry, i) => (
              <WidgetRow
                key={entry.id}
                entry={entry}
                first={i === 0}
                last={i === layout.widgets.length - 1}
                layout={layout}
                onSave={onSave}
                onEditSettings={editSettings}
              />
            ))}
          </List>
          {layout && (
            <AddRow
              layout={layout}
              onAdd={(next, id) => {
                onSave(next)
                editSettings(id)
              }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button
            data-testid="overview-customize-reset"
            disabled={layout === null || isDefaultOverviewLayout(layout)}
            onClick={() => {
              if (layout) onSave(resetOverviewLayout(layout))
            }}
          >
            Reset
          </Button>
          <Button
            data-testid="overview-customize-done"
            onClick={() => {
              setOpen(false)
            }}
          >
            Done
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
