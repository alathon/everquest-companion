// spells/SpellSetGems.tsx - ONE SET'S FOURTEEN GEMS IN THE SPELL SET EDITOR (fork #13, P2, beta).
//
// Each gem: its spell (or empty), move up or down, clear, and change: a search of the player's own
// spells_us.txt (the macro editor's lookup, src/main/spellIds.ts), only spells the Lines tab's
// classes can scribe. The edits are src/shared/spellSetsEdit.ts; nothing reaches the game here.

import { type JSX, useEffect, useState } from 'react'
import { Button, IconButton, List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import type { SpellIdRow } from '@shared/macros/spellIds'
import { moveGem, setGem, type SpellSetDraft } from '@shared/spellSetsEdit'
import { SearchField } from '../../lib/SearchField'
import type { SpellSetEditor } from './useSpellSetEditor'

const SEARCH_DELAY_MS = 150

interface Found {
  text: string
  rows: SpellIdRow[]
  available: boolean
}

/** The player's spells whose name holds the words, for the classes given. */
function useClassSpellSearch(text: string, classes: readonly string[]): Found | null {
  const [found, setFound] = useState<Found | null>(null)
  const asked = text.trim()
  const key = classes.join(',')
  useEffect(() => {
    if (asked === '') {
      setFound(null)
      return undefined
    }
    let live = true
    const timer = setTimeout(() => {
      const ask = { text: asked, ids: [], classes: key === '' ? [] : key.split(',') }
      void window.eq.spellIdLookup(ask).then((reply) => {
        if (live) setFound({ text: asked, rows: reply.rows, available: reply.available })
      })
    }, SEARCH_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [asked, key])
  return found
}

function finderStatus(text: string, found: Found | null): string | null {
  if (text.trim() === '') return 'Type a spell name.'
  if (found?.text !== text.trim()) return 'Searching your spell file.'
  if (!found.available) return 'Your EverQuest spell file could not be read.'
  return found.rows.length === 0 ? 'No spell of your classes matches.' : null
}

/** Pick a spell for one gem. */
function GemFinder({ classes, onPick, onClose }: { classes: readonly string[]; onPick: (row: SpellIdRow) => void; onClose: () => void }): JSX.Element {
  const [text, setText] = useState('')
  const found = useClassSpellSearch(text, classes)
  const status = finderStatus(text, found)
  const rows = found !== null && found.text === text.trim() ? found.rows : []
  return (
    <Stack spacing={0.5} sx={{ pl: 4, pb: 0.5 }} data-testid="spell-set-edit-finder">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <SearchField
          query={text}
          onChange={setText}
          placeholder="Spell name"
          testid="spell-set-edit-search"
          clearTestid="spell-set-edit-search-clear"
          ariaLabel="Find a spell by name"
          clearLabel="Clear the spell search"
          sx={{ flexGrow: 1 }}
        />
        <Button size="small" onClick={onClose}>
          Close
        </Button>
      </Stack>
      {status !== null && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {status}
        </Typography>
      )}
      <List dense disablePadding sx={{ maxHeight: 200, overflow: 'auto' }}>
        {rows.map((r) => (
          <ListItemButton key={r.id} data-testid="spell-set-edit-result" sx={{ borderRadius: 1 }} onClick={() => onPick(r)}>
            <ListItemText primary={r.name} secondary={`id ${String(r.id)}, ${r.classes}`} slotProps={{ secondary: { noWrap: true } }} />
          </ListItemButton>
        ))}
      </List>
    </Stack>
  )
}

interface GemProps {
  editor: SpellSetEditor
  set: SpellSetDraft
  classes: readonly string[]
}

export default function SpellSetGems({ editor, set, classes }: GemProps): JSX.Element {
  const [picking, setPicking] = useState<number | null>(null)
  const last = set.gems.length - 1
  return (
    <Stack sx={{ pl: 1, pb: 1 }} data-testid="spell-set-edit-gems">
      {set.gems.map((g, i) => (
        <Stack key={i}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} data-testid="spell-set-edit-gem">
            <Typography variant="body2" sx={{ color: 'text.secondary', width: 24, textAlign: 'right' }}>
              {`${String(i + 1)}.`}
            </Typography>
            <Typography variant="body2" sx={{ minWidth: 220, color: g === null ? 'text.disabled' : 'text.primary' }}>
              {g === null ? 'empty' : editor.nameOf(g)}
            </Typography>
            <IconButton size="small" aria-label="Move up" disabled={i === 0} onClick={() => editor.edit((s) => moveGem(s, set.key, i, i - 1))}>
              <KeyboardArrowUpIcon fontSize="inherit" />
            </IconButton>
            <IconButton size="small" aria-label="Move down" disabled={i === last} onClick={() => editor.edit((s) => moveGem(s, set.key, i, i + 1))}>
              <KeyboardArrowDownIcon fontSize="inherit" />
            </IconButton>
            <Button size="small" onClick={() => setPicking(picking === i ? null : i)} data-testid="spell-set-edit-change">
              Change
            </Button>
            <Button size="small" disabled={g === null} onClick={() => editor.edit((s) => setGem(s, set.key, i, null))}>
              Clear
            </Button>
          </Stack>
          {picking === i && (
            <GemFinder
              classes={classes}
              onClose={() => setPicking(null)}
              onPick={(row) => {
                editor.learn({ [String(row.id)]: row.name })
                editor.edit((s) => setGem(s, set.key, i, row.id))
                setPicking(null)
              }}
            />
          )}
        </Stack>
      ))}
    </Stack>
  )
}
