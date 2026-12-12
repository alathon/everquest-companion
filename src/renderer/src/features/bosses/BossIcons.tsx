// BossIcons — the small icons row on every boss, in both views and densities (owner-approved mockup,
// 2026-12-11; the circle-i left it 2026-12-12): the voidling (a red portal, as voidlings are red in game;
// hover = its zone and /loc), the gold star when a drop is on your wish list, the gold quest scroll when a
// quest offered to one of your classes needs the boss (drawn only then; hover = those quests), and your
// notepad (filled when the boss has a note; hover = its first line). A cell with nothing to say stays a
// blank of the same width, so a List column's icons line up.
//
// Also the notepad's editor (one block: the List's popover and the detail panel) and the voidling hook.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Popover, TextField, Typography } from '@mui/material'
import AssignmentIcon from '@mui/icons-material/Assignment'
import StarIcon from '@mui/icons-material/Star'
import StickyNote2Icon from '@mui/icons-material/StickyNote2'
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined'
import type { RaidTarget, RaidVoidling } from '@shared/types'
import type { ZoneShort } from '@shared/maps'
import { getBossData } from '../../data'
import { useVoidlingSpots } from '../maps/useVoidlings'
import { Tooltip } from '../../lib/Tooltip'
import { VoidlingGlyph } from '../../lib/VoidlingGlyph'
import { useDetail } from './BossInfo'
import { raidVoidlingFor, voidlingLine } from './raidEras'
import type { BossView } from './useBossFacts'
import { flushRaidNotes, setRaidNote, useRaidNote } from './useRaidNotes'

const ROSTER = getBossData().targets

/** A raid target's voidling (raidEras.raidVoidlingFor, with the same-zone fallback) and its map stem. */
export function useBossVoidling(target: RaidTarget): { v: RaidVoidling | undefined; short: ZoneShort | undefined } {
  const spots = useVoidlingSpots()
  return useMemo(() => {
    const v = raidVoidlingFor(target, spots, ROSTER)
    return { v, short: v === undefined ? undefined : spots.find((s) => s.zone === v.zone)?.short }
  }, [target, spots])
}

/** The hover of the voidling icon: where, the /loc or "no /loc yet", and where that came from. */
export const voidlingTitle = (v: RaidVoidling): string => `${voidlingLine(v)} (${v.source})`

/** An icon cell: a fixed box, so a row with nothing to say keeps its neighbours in line. */
function Cell({ size, children }: { size: number; children?: JSX.Element | false }): JSX.Element {
  return <Box sx={{ width: size + 2, height: size + 2, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{children}</Box>
}

/** The notepad icon. `onOpen` gets the icon (List anchors its popover there). */
export function NoteButton({ name, size, onOpen }: { name: string; size: number; onOpen: (el: HTMLElement) => void }): JSX.Element {
  const note = useRaidNote(name)
  const has = note.text !== ''
  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      data-testid="boss-note"
      data-has-note={has ? 'true' : undefined}
      aria-label={has ? `Your note on ${name}` : `Add a note about ${name}`}
      title={has ? `Your note: ${note.firstLine} (click to edit)` : 'Add your own note about this boss'}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(e.currentTarget)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        e.stopPropagation()
        onOpen(e.currentTarget)
      }}
      sx={{ display: 'inline-flex', cursor: 'pointer', borderRadius: 0.5, color: has ? '#e8d9a8' : 'text.disabled', opacity: has ? 1 : 0.7, '&:hover': { opacity: 1, color: has ? '#e8d9a8' : 'text.primary' } }}
    >
      {has ? <StickyNote2Icon sx={{ fontSize: size }} /> : <StickyNote2OutlinedIcon sx={{ fontSize: size }} />}
    </Box>
  )
}

/** The note editor: saves as you type (useRaidNotes), Clear, and the List popover's Done. */
export function NoteEditor({ name, autoFocus, onDone }: { name: string; autoFocus?: boolean; onDone?: () => void }): JSX.Element {
  const note = useRaidNote(name)
  const [typed, setTyped] = useState(false)
  return (
    <Box data-testid="boss-note-editor" onClick={(e) => e.stopPropagation()}>
      <TextField
        multiline
        minRows={4}
        maxRows={12}
        fullWidth
        size="small"
        autoFocus={autoFocus}
        disabled={!note.ready}
        placeholder="Strategy, what dropped, who to bring..."
        value={note.text}
        onChange={(e) => {
          setTyped(true)
          setRaidNote(name, e.target.value)
        }}
        onBlur={flushRaidNotes}
        slotProps={{ htmlInput: { 'data-testid': 'boss-note-text', 'aria-label': `Your note on ${name}` } }}
        sx={{ '& textarea': { fontSize: 13 } }}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
        <Typography sx={{ flex: 1, fontSize: 11, color: 'text.disabled' }}>{typed || note.text !== '' ? 'Saved · shared by all your characters' : 'Saves as you type · shared by all your characters'}</Typography>
        <Button size="small" color="inherit" sx={{ color: 'text.secondary', minWidth: 0 }} disabled={note.text === ''} onClick={() => setRaidNote(name, '')}>
          Clear
        </Button>
        {onDone && (
          <Button size="small" color="inherit" sx={{ color: 'text.secondary', minWidth: 0 }} onClick={onDone}>
            Done
          </Button>
        )}
      </Box>
    </Box>
  )
}

/** The List's notepad popover. */
function NotePopover({ name, anchor, onClose }: { name: string; anchor: HTMLElement | null; onClose: () => void }): JSX.Element {
  const close = (): void => {
    flushRaidNotes()
    onClose()
  }
  return (
    <Popover
      open={anchor !== null}
      anchorEl={anchor}
      onClose={close}
      onClick={(e) => e.stopPropagation()}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      slotProps={{ paper: { sx: { width: 320, p: 1.25 }, 'data-testid': 'boss-note-popover' } as object }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75, color: '#e8d9a8', fontSize: 12, fontWeight: 600 }}>
        <StickyNote2Icon sx={{ fontSize: 14 }} />
        Your notes · {name}
      </Box>
      <NoteEditor name={name} autoFocus onDone={close} />
    </Popover>
  )
}

/** Focus the detail panel's note editor once it has drawn (Tile, and List's pinned panel). */
function focusPanelNote(): void {
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      const ta = document.querySelector<HTMLTextAreaElement>('[data-testid="boss-detail"] [data-testid="boss-note-text"]')
      ta?.focus()
      ta?.scrollIntoView({ block: 'nearest' })
    })
  )
}

/** The quests offered to one of your classes that need this boss, as a hover. */
export const classQuestTitle = (quests: readonly string[]): string => `A quest for your class needs this boss: ${quests.join(', ')}`

/**
 * The row of four. `view` is the boss as useBossFacts reads it (null while the catalogs load: no star,
 * no quest scroll). `popover`: the List opens the note in a popover; the Tile pins the boss and opens it in
 * the panel.
 */
export function BossIcons({ target, view, size, popover }: { target: RaidTarget; view: BossView | null; size: number; popover: boolean }): JSX.Element {
  const { v } = useBossVoidling(target)
  const { store } = useDetail()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const wished = view?.facts.wished ?? []
  const mine = view?.facts.classQuests ?? []
  const openNote = (el: HTMLElement): void => {
    if (popover) {
      setAnchor(el)
      return
    }
    store.pin(target.name)
    focusPanelNote()
  }
  return (
    <Box data-testid="boss-icons" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
      <Cell size={size}>
        {v !== undefined && (
          <Tooltip title={voidlingTitle(v)}>
            <Box component="span" data-testid="boss-icon-voidling" sx={{ display: 'inline-flex' }}>
              <VoidlingGlyph size={size} />
            </Box>
          </Tooltip>
        )}
      </Cell>
      <Cell size={size}>
        {wished.length > 0 && (
          <Tooltip title={`On your wish list: ${wished.join(', ')}`}>
            <StarIcon data-testid="boss-icon-wish" sx={{ fontSize: size, color: 'primary.main' }} />
          </Tooltip>
        )}
      </Cell>
      <Cell size={size}>
        {mine.length > 0 && (
          <Tooltip title={classQuestTitle(mine)}>
            <AssignmentIcon data-testid="boss-icon-quest" sx={{ fontSize: size, color: 'primary.main' }} />
          </Tooltip>
        )}
      </Cell>
      <Cell size={size}>
        <NoteButton name={target.name} size={size - 1} onOpen={openNote} />
      </Cell>
      {popover && <NotePopover name={target.name} anchor={anchor} onClose={() => setAnchor(null)} />}
    </Box>
  )
}
