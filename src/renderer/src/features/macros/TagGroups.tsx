// macros/TagGroups.tsx — "Groups...": a group is every macro carrying one tag. Its macros are put on
// this character's empty buttons, or taken off it again, for the player at the button limit who
// swaps a zone's macros in and out (fork #11), or who keeps macros together to load at once (#12).
// A group is saved from selected buttons with "Save as group..." (ButtonSelection.tsx).

import { type JSX, useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { putTagOn, tagGroupMacros, tagGroupStatus, tagStatusText, takeTagOff } from '@shared/macros/groups'
import { usedTagList } from '@shared/macros/tags'
import type { MacroSet } from '@shared/macros/types'
import { MONO_SX, Quiet } from './macroParts'
import { Tooltip } from '../../lib/Tooltip'
import { useMacroUi } from './macroUi'
import type { MacroStore } from './useMacroLibrary'

interface TagGroupsProps {
  store: MacroStore
  /** The character's own layout. */
  set: MacroSet
  onClose: () => void
}

function macrosText(n: number): string {
  return n === 1 ? '1 macro' : `${String(n)} macros`
}

/** The group's macros in the order they would land, the ones already on this character greyed. */
function GroupMembers({ store, set, tag }: { store: MacroStore; set: MacroSet; tag: string }): JSX.Element | null {
  const members = tag === '' ? [] : tagGroupMacros(store.library, tag)
  if (members.length === 0) return null
  const here = new Set(Object.values(set.slots))
  return (
    <Stack spacing={0} sx={{ maxHeight: 180, overflow: 'auto' }} data-testid="macro-tag-groups-members">
      {members.map((m) => (
        <Typography key={m.id} variant="body2" sx={{ ...MONO_SX, color: here.has(m.id) ? 'text.secondary' : 'text.primary' }} noWrap>
          {m.name === '' ? 'Unnamed' : m.name}
          {here.has(m.id) ? ' (on this character)' : ''}
        </Typography>
      ))}
    </Stack>
  )
}

export function TagGroupsDialog({ store, set, onClose }: TagGroupsProps): JSX.Element {
  const ui = useMacroUi()
  const tags = usedTagList(store.library)
  const [tag, setTag] = useState(tags.at(0)?.tag ?? '')
  const status = tag === '' ? null : tagGroupStatus(store.library, set, tag)
  const fits = status?.plan.landing.length ?? 0
  const short = status !== null && status.plan.left > 0
  const put = (): void => {
    store.change((current) => putTagOn(current, set.id, tag))
    ui.notify(`Put ${macrosText(fits)} on empty buttons`)
    onClose()
  }
  const takeOff = (): void => {
    store.change((current) => takeTagOff(current, set.id, tag))
    ui.notify(`Took ${macrosText(status?.onCharacter ?? 0)} off. They stay in the library.`)
    onClose()
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" data-testid="macro-tag-groups-dialog">
      <DialogTitle>Groups</DialogTitle>
      <DialogContent>
        <Stack spacing={1}>
          {tags.length === 0 ? (
            <Quiet testid="macro-tag-groups-none">No group yet. Select buttons, then Save as group...</Quiet>
          ) : (
            <TextField
              select
              size="small"
              label="Group (a tag)"
              value={tag}
              onChange={(e) => {
                setTag(e.target.value)
              }}
              sx={{ mt: 1 }}
              data-testid="macro-tag-groups-tag"
            >
              {tags.map((t) => (
                <MenuItem key={t.tag} value={t.tag}>
                  {t.tag} ({t.count})
                </MenuItem>
              ))}
            </TextField>
          )}
          <GroupMembers store={store} set={set} tag={tag} />
          {status !== null && (
            <Typography variant="body2" sx={{ color: short ? 'warning.main' : 'text.primary' }} data-testid="macro-tag-groups-status">
              {tagStatusText(status)}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="macro-tag-groups-cancel">
          Cancel
        </Button>
        <Button disabled={status === null || status.onCharacter === 0} onClick={takeOff} data-testid="macro-tag-groups-off">
          Take off this character
        </Button>
        <Button variant="contained" disabled={fits === 0} onClick={put} data-testid="macro-tag-groups-put">
          {short ? `Put the ${String(fits)} that fit` : 'Put on empty buttons'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/** "Groups...", on the page row: the groups put on or taken off this character in one step. */
export function GroupsButton({ store, set, disabled }: { store: MacroStore; set: MacroSet; disabled: boolean }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip title="Put a saved group of macros on this character's empty buttons, or take it off.">
        <span>
          <Button
            size="small"
            variant="outlined"
            disabled={disabled}
            data-testid="macro-groups-open"
            onClick={() => {
              setOpen(true)
            }}
          >
            Groups
          </Button>
        </span>
      </Tooltip>
      {open && (
        <TagGroupsDialog
          store={store}
          set={set}
          onClose={() => {
            setOpen(false)
          }}
        />
      )}
    </>
  )
}
