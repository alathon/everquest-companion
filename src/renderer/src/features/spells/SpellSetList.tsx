// spells/SpellSetList.tsx - THE WORKBENCH'S LEFT PANEL: THE FILE'S SETS (fork #13, design B).
//
// Find a set, "+ New", and the staged sets: name, spell count, a dot when unsent, the look-alike tag
// ("same" spells as another set, or "≈N" apart: the "I have way too many spell sets saved" half of
// fork #13), and a box each for deleting several at once. Clicking a set picks it for the middle.
// "Copy in" adds a set from any character file (or duplicates one of this file's), as the editor
// page did before 2026-12-01 (`copySources`).
// Every change is staged (spellSetStageStore.ts) until Send.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Checkbox, Chip, Menu, MenuItem, Stack, Typography } from '@mui/material'
import { addSet, copySources, deleteSets } from '@shared/spellSetsEdit'
import { SPELL_SET_SLOTS, type SpellSetFile } from '@shared/spellSetsFile'
import { findSets, likenessTags, stagedStatus, type StagedSets } from '@shared/spellSetStage'
import { SearchField } from '../../lib/SearchField'
import { TINY_CHIP } from './LoadoutRows'
import { useFilterState } from '../../lib/useViewHistory'
import { ClearFilters } from '../../lib/ClearFilters'
import type { SpellSetEditor } from './useSpellSetEditor'

interface ListProps {
  editor: SpellSetEditor
  staged: StagedSets
  /** Every character file with sets, for Copy in. */
  files: readonly SpellSetFile[]
  picked: string | null
  onPick: (key: string) => void
}

/** "Copy in": a set from another character file (or this one) added as a new set. */
function CopyIn({ editor, files, onPick, disabled }: { editor: SpellSetEditor; files: readonly SpellSetFile[]; onPick: (key: string) => void; disabled: boolean }): JSX.Element {
  const [at, setAt] = useState<HTMLElement | null>(null)
  const sources = useMemo(() => copySources(files, editor.file.file), [files, editor.file.file])
  return (
    <>
      <Button size="small" disabled={disabled || sources.length === 0} onClick={(e) => setAt(e.currentTarget)} data-testid="spell-sets-copy-in" sx={{ mt: 0.5 }}>
        Copy in ▾
      </Button>
      <Menu anchorEl={at} open={at !== null} onClose={() => setAt(null)} slotProps={{ paper: { sx: { maxHeight: 420 } } }}>
        {sources.map((c) => (
          <MenuItem
            key={c.key}
            data-testid="spell-sets-copy-in-item"
            onClick={() => {
              const next = addSet(editor.sets, c.set.name, c.set.gems)
              editor.edit(() => next)
              const made = next.at(-1)
              if (made !== undefined) onPick(made.key)
              setAt(null)
            }}
          >
            {c.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** Delete the ticked sets, or clear the ticks. */
function CheckedBar({ count, onDelete, onClear }: { count: number; onDelete: () => void; onClear: () => void }): JSX.Element | null {
  if (count === 0) return null
  return (
    <Stack direction="row" spacing={1} sx={{ mt: 0.75 }}>
      <Button size="small" color="error" variant="outlined" onClick={onDelete} data-testid="spell-sets-delete-checked">
        {`Delete ${String(count)} set${count === 1 ? '' : 's'}`}
      </Button>
      <Button size="small" onClick={onClear}>
        Clear
      </Button>
    </Stack>
  )
}

export default function SpellSetList({ editor, staged, files, picked, onPick }: ListProps): JSX.Element {
  // the search rides the history entry a link leaves (lib/viewHistory.ts)
  const [find, setFind] = useFilterState('spellLines', 'find', '')
  const [checked, setChecked] = useState<string[]>([])
  const shown = useMemo(() => findSets(editor.sets, find), [editor.sets, find])
  const tags = useMemo(() => likenessTags(editor.sets), [editor.sets])
  const status = useMemo(() => stagedStatus(staged), [staged])
  const live = new Set(editor.sets.map((s) => s.key))
  const ticks = checked.filter((k) => live.has(k))
  const full = editor.sets.length >= SPELL_SET_SLOTS
  const toggle = (key: string): void => setChecked((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]))
  const add = (): void => {
    const next = addSet(editor.sets, 'New set')
    editor.edit(() => next)
    const made = next.at(-1)
    if (made !== undefined) onPick(made.key)
  }
  return (
    <Box data-testid="spell-sets-list-panel" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1, minWidth: 0 }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <SearchField
          query={find}
          onChange={setFind}
          placeholder="Find a set"
          testid="spell-sets-find"
          clearTestid="spell-sets-find-clear"
          ariaLabel="Find a set by name"
          clearLabel="Clear the set search"
          sx={{ flexGrow: 1, minWidth: 0 }}
        />
        <ClearFilters view="spellLines" />
        <Button size="small" variant="outlined" disabled={full} onClick={add} data-testid="spell-sets-new" sx={{ flexShrink: 0 }}>
          + New
        </Button>
      </Stack>
      <CopyIn editor={editor} files={files} onPick={onPick} disabled={full} />
      <CheckedBar
        count={ticks.length}
        onDelete={() => {
          editor.edit((s) => deleteSets(s, ticks))
          setChecked([])
        }}
        onClear={() => setChecked([])}
      />
      <Box sx={{ mt: 0.75, maxHeight: 560, overflow: 'auto' }}>
        {shown.map((s) => {
          const count = s.gems.reduce<number>((n, g) => (g === null ? n : n + 1), 0)
          const tag = tags[s.key]
          const on = s.key === picked
          return (
            <Stack
              key={s.key}
              direction="row"
              spacing={0.5}
              data-testid="spell-sets-set"
              data-set={s.name}
              data-count={count}
              data-selected={on ? '1' : '0'}
              onClick={() => onPick(s.key)}
              sx={{ alignItems: 'center', px: 0.5, borderRadius: 1, cursor: 'pointer', bgcolor: on ? 'action.selected' : undefined, '&:hover': { bgcolor: on ? 'action.selected' : 'action.hover' } }}
            >
              <Checkbox
                size="small"
                checked={ticks.includes(s.key)}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggle(s.key)}
                slotProps={{ input: { 'aria-label': `Tick ${s.name}`, 'data-testid': 'spell-sets-set-check' } as Record<string, string> }}
                sx={{ p: 0.25 }}
              />
              <Typography variant="body2" noWrap sx={{ flexGrow: 1, minWidth: 0, fontWeight: on ? 600 : 400 }}>
                {s.name.trim() === '' ? '(no name)' : s.name}
              </Typography>
              {status[s.key] !== undefined && (
                <Box title={status[s.key] === 'new' ? 'New, unsent' : 'Edited, unsent'} sx={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, bgcolor: status[s.key] === 'new' ? 'success.main' : 'warning.main' }} />
              )}
              {tag !== undefined && (
                <Chip size="small" variant="outlined" color="info" label={tag.tag} title={tag.apart === 0 ? `Same spells as ${tag.other}` : `${String(tag.apart)} apart from ${tag.other}`} sx={TINY_CHIP} />
              )}
              <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 16, textAlign: 'right' }}>
                {count}
              </Typography>
            </Stack>
          )
        })}
      </Box>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.75 }} data-testid="spell-sets-save-confirm">
        {'The game can ask before you save over a set: Options > Automations > "Save Set".'}
      </Typography>
    </Box>
  )
}
