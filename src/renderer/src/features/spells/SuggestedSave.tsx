// spells/SuggestedSave.tsx - SAVE THE SUGGESTION, AND ITS DIFFERENCE FROM A SAVED SET (fork #13).
//
// Owner, 2026-12-01: "Suggested sets to be able to be "Saved to" a set (either overwriting or a new
// set)", and "under Suggested, include the DIFF from option C" (the clickable mockup). So beside the
// suggested gems: "Save as new set" (one click, the name prefilled `SH:Buff`, editable), "Overwrite"
// (the sets closest first), and the closest saved set against the suggestion as the changes to make
// (owner, 2026-12-01: "perhaps highlight the spell that's being recommended to change"): one row a
// change, "your spell -> suggested spell" with the incoming spell highlighted, then "add X" or
// "drop Y", the spells both hold on one collapsed dimmed line, with one-click Overwrite. This is the
// one compare
// on the pane (the side by side "Compare a saved set" of 2026-11-30 folded in): its picker still
// remembers the choice (spellSetsViewPicks.ts) and offers every character file's sets, defaulting to
// the closest set of the file saved into.
//
// Saves go to the Saved Set Workbench's file and are staged there (spellSetStageStore.ts), with the
// same unsent bar; nothing reaches the game without Send. The ranking is src/shared/spellSetStage.ts
// `compareChoices` / `closestSets`, the matching `pairSavedWithSuggested`, the rows `swapsFromPairs`
// (spellSetSwaps.ts); all node-tested.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Link, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import { addSet, fillSet, renameSet, SPELL_SET_NAME_MAX, suggestedIds, suggestedSetName } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { compareChoices, olderRungs, overwriteChoices, type CompareChoice } from '@shared/spellSetStage'
import { pairSavedWithSuggested, savedSetChoices, type SuggestedGem, type SuggestedSet } from '@shared/spellSetSuggest'
import { sameLine, swapsFromPairs, swapsHeader, type SpellSwap } from '@shared/spellSetSwaps'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { SpellTooltip } from '../../lib/SpellCard'
import SpellIcon from './SpellIcon'
import SpellSetSendBar from './SpellSetSendBar'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { markSavedAs, pickStaged, useStageState } from './spellSetStageStore'
import { useSpellIdsFor } from './useSpellIdsFor'
import { type SpellSetEditor, useSpellSetEditor } from './useSpellSetEditor'
import { useWorkbenchFile } from './useWorkbenchFile'

interface SaveProps {
  set: SuggestedSet
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  cap: number
}

/** The unsent bar for the file the pane saves into, once something is staged. */
export function SuggestedSaveBar(): JSX.Element | null {
  const { reply, file } = useWorkbenchFile()
  if (reply === null || file === undefined) return null
  return <BarFor file={file} names={reply.names} />
}

function BarFor({ file, names }: { file: SpellSetFile; names: Readonly<Record<string, string>> }): JSX.Element | null {
  const editor = useSpellSetEditor(file, names)
  return <SpellSetSendBar editor={editor} hideWhenClean />
}

/** The suggestion's names as the file's ids (`exact` lookup), learned for the names shown. */
function useSuggestedIds(set: SuggestedSet, classes: readonly ClassAbbr[], editor: SpellSetEditor) {
  const names = useMemo(() => set.gems.map((g) => g.name), [set.gems])
  const idOf = useSpellIdsFor(names, classes)
  const ready = names.every((n) => idOf(n) !== undefined) && names.some((n) => typeof idOf(n) === 'number')
  const take = (): { ids: number[]; missing: string[] } => {
    const known: Record<string, number> = {}
    const learned: Record<string, string> = {}
    for (const n of names) {
      const id = idOf(n)
      if (typeof id === 'number') {
        known[n] = id
        learned[String(id)] = n
      }
    }
    editor.learn(learned)
    return suggestedIds(names, known)
  }
  return { ready, take }
}

/** The spell that goes: muted and struck through. */
function Outgoing({ name }: { name: string }): JSX.Element {
  return (
    <Typography variant="body2" noWrap sx={{ color: 'text.secondary', textDecoration: 'line-through' }} data-testid="spell-suggest-swap-out">
      {name}
    </Typography>
  )
}

/** The suggested spell that comes in: the highlighted one, with its icon and card. */
function Incoming({ gem }: { gem: SuggestedGem }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <SpellIcon iconId={gem.iconId} />
      <SpellTooltip name={gem.name} placement="right">
        <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: 'success.main' }} data-testid="spell-suggest-swap-in">
          {gem.name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The left column: the spell that goes, or the word for a one-sided change. */
function SwapLead({ s }: { s: SpellSwap<SuggestedGem> }): JSX.Element {
  if (s.kind === 'add' || s.out === undefined) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        add
      </Typography>
    )
  }
  if (s.kind === 'drop') {
    return (
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          drop
        </Typography>
        <Outgoing name={s.out} />
      </Stack>
    )
  }
  return <Outgoing name={s.out} />
}

/** One change: "your spell → suggested spell", "add X" or "drop Y" (owner, 2026-12-01: "highlight the spell that's being recommended"). */
function SwapRow({ s }: { s: SpellSwap<SuggestedGem> }): JSX.Element {
  const arrow = s.kind === 'upgrade' || s.kind === 'swap'
  return (
    <Stack
      direction="row"
      spacing={0.75}
      sx={{ alignItems: 'center', py: 0.125 }}
      data-testid="spell-suggest-swap"
      data-kind={s.kind}
      data-out={s.out ?? ''}
      data-in={s.in?.name ?? ''}
    >
      <Box sx={{ width: '13rem', flexShrink: 0, display: 'flex', justifyContent: s.kind === 'add' ? 'flex-end' : 'flex-start', minWidth: 0 }}>
        <SwapLead s={s} />
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', width: 16, textAlign: 'center' }}>
        {arrow ? '→' : ''}
      </Typography>
      {s.in !== undefined && <Incoming gem={s.in} />}
      {s.kind === 'upgrade' && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          newer rank
        </Typography>
      )}
    </Stack>
  )
}

/** What both sides hold: one collapsed, dimmed line, opened on a click (owner, 2026-11-30: "dim them"). */
function Same({ gems }: { gems: readonly SuggestedGem[] }): JSX.Element | null {
  const open = useSpellSetsView().sameOpen
  if (gems.length === 0) return null
  return (
    <Box sx={{ opacity: 0.6, mt: 0.5 }} data-testid="spell-suggest-swaps-same">
      <Link
        component="button"
        variant="caption"
        underline="hover"
        color="text.secondary"
        onClick={() => setSpellSetsView({ sameOpen: !open })}
        aria-expanded={open}
        data-testid="spell-suggest-swaps-same-toggle"
      >
        {`${open ? '▾' : '▸'} ${sameLine(gems.length)}`}
      </Link>
      {open && (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', pl: 1.5, mt: 0.25 }} data-testid="spell-suggest-swaps-same-list">
          {gems.map((g) => (
            <Stack key={g.name} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <SpellIcon iconId={g.iconId} />
              <SpellTooltip name={g.name} placement="right">
                <Typography variant="caption">{g.name}</Typography>
              </SpellTooltip>
            </Stack>
          ))}
        </Stack>
      )}
    </Box>
  )
}

/** The compared set against the suggestion: the picker, the summary, the rows that differ, Overwrite. */
function Diff({ p, editor, choices, onOverwrite }: { p: SaveProps; editor: SpellSetEditor; choices: CompareChoice[]; onOverwrite: (key: string) => void }): JSX.Element | null {
  const stored = useSpellSetsView().compare
  const ranks = useObservedSpellRanks()
  const picked = choices.find((c) => c.key === stored) ?? choices.at(0)
  const pairing = useMemo(
    () => (picked === undefined ? null : pairSavedWithSuggested(picked.spells, p.set.gems, p.data.spells, { classes: p.classes, level: p.level, cap: p.cap, ranks })),
    [picked, p.set.gems, p.data.spells, p.classes, p.level, p.cap, ranks]
  )
  const list = useMemo(() => (pairing === null ? null : swapsFromPairs(pairing.pairs)), [pairing])
  if (picked === undefined || list === null) return null
  const target = picked.draftKey === undefined ? undefined : editor.sets.find((s) => s.key === picked.draftKey)
  const differs = list.swaps.length > 0
  return (
    <Box sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }} data-testid="spell-suggest-compare">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField
          select
          size="small"
          label={picked === choices.at(0) && stored !== picked.key ? 'Closest saved set' : 'Compare with'}
          value={picked.key}
          onChange={(e) => setSpellSetsView({ compare: e.target.value })}
          sx={{ minWidth: 260, maxWidth: '100%' }}
          slotProps={{ htmlInput: { 'data-testid': 'spell-suggest-compare-set' } }}
        >
          {choices.map((c) => (
            <MenuItem key={c.key} value={c.key}>
              {c.label}
            </MenuItem>
          ))}
        </TextField>
        {target !== undefined && differs && (
          <Button size="small" variant="outlined" onClick={() => onOverwrite(target.key)} data-testid="spell-suggest-closest-overwrite">
            {`Overwrite ${target.name}`}
          </Button>
        )}
      </Stack>
      <Typography variant="body2" sx={{ mt: 0.75, mb: 0.25 }} data-testid="spell-suggest-swaps-header">
        {swapsHeader(picked.name, list.swaps.length)}
      </Typography>
      <Box data-testid="spell-suggest-swaps">
        {list.swaps.map((s) => (
          <SwapRow key={`${s.kind}|${s.out ?? ''}|${s.in?.name ?? ''}`} s={s} />
        ))}
      </Box>
      <Same gems={list.same} />
    </Box>
  )
}

/** "Saved as" with the staged set's name, to rename it where it was saved. */
function SavedAs({ editor, fileName }: { editor: SpellSetEditor; fileName: string }): JSX.Element | null {
  const key = useStageState().savedAs[fileName]
  const saved = editor.sets.find((s) => s.key === key)
  if (saved === undefined) return null
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 0.75 }} data-testid="spell-suggest-saved-as">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Saved as
      </Typography>
      <TextField
        size="small"
        value={saved.name}
        onChange={(e) => editor.edit((s) => renameSet(s, saved.key, e.target.value), `rename:${saved.key}`)}
        slotProps={{ htmlInput: { 'aria-label': 'Rename the saved set', 'data-testid': 'spell-suggest-saved-name' } }}
        sx={{ width: 170 }}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{`${String(saved.name.trim().length)}/${String(SPELL_SET_NAME_MAX)}`}</Typography>
    </Stack>
  )
}

function SaveBox({ p, file, names }: { p: SaveProps; file: SpellSetFile; names: Readonly<Record<string, string>> }): JSX.Element {
  const editor = useSpellSetEditor(file, names)
  const me = useModule<CharacterSnap>('character')?.character?.name
  const reply = useWorkbenchFile().reply
  const [typed, setTyped] = useState<string | null>(null)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [missing, setMissing] = useState<string[]>([])
  const { ready, take } = useSuggestedIds(p.set, p.classes, editor)
  const prefill = suggestedSetName(editor.sets, p.classes, p.set.kind)
  const suggestedNames = useMemo(() => p.set.gems.map((g) => g.name), [p.set.gems])
  const staged = useMemo(
    () => editor.sets.map((s) => ({ key: s.key, name: s.name, spells: s.gems.filter((g): g is number => g !== null).map(editor.nameOf) })),
    [editor.sets, editor.nameOf]
  )
  const allNames = useMemo(() => staged.flatMap((s) => s.spells), [staged])
  const newer = useMemo(() => olderRungs(allNames, p.data.spells, { classes: p.classes, level: p.level, cap: p.cap }), [allNames, p.data.spells, p.classes, p.level, p.cap])
  const choices = useMemo(
    () => compareChoices(file.file, staged, savedSetChoices(reply, me), { suggested: suggestedNames, newer }),
    [file.file, staged, reply, me, suggestedNames, newer]
  )
  const saveNew = (): void => {
    const got = take()
    const next = addSet(editor.sets, typed ?? prefill, got.ids)
    editor.edit(() => next)
    const made = next.at(-1)
    if (made !== undefined) {
      markSavedAs(file.file, made.key)
      pickStaged(file.file, { key: made.key, gem: 0 })
    }
    setMissing(got.missing)
    setTyped(null)
  }
  const overwrite = (key: string): void => {
    const got = take()
    editor.edit((s) => fillSet(s, key, got.ids))
    pickStaged(file.file, { key, gem: 0 })
    setMissing(got.missing)
    setMenu(null)
  }
  const own = useMemo(() => overwriteChoices(choices), [choices])
  return (
    <Box data-testid="spell-suggest-save" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1, mb: 1 }}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField
          size="small"
          value={typed ?? prefill}
          onChange={(e) => setTyped(e.target.value)}
          slotProps={{ htmlInput: { 'aria-label': 'Name for the new set', 'data-testid': 'spell-suggest-save-name' } }}
          sx={{ width: 160 }}
        />
        <Button size="small" variant="contained" disabled={!ready} onClick={saveNew} data-testid="spell-suggest-save-new">
          Save as new set
        </Button>
        <Button size="small" variant="outlined" disabled={!ready || own.length === 0} onClick={(e) => setMenu(e.currentTarget)} data-testid="spell-suggest-overwrite">
          Overwrite ▾
        </Button>
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-save-into">
          {`into ${file.character}, loadout ${String(file.loadout)}; staged until Send`}
        </Typography>
      </Stack>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        {own.map((c) => (
          <MenuItem key={c.key} onClick={() => overwrite(c.draftKey ?? '')} data-testid="spell-suggest-overwrite-item" data-set={c.label}>
            {c.label}
          </MenuItem>
        ))}
      </Menu>
      <SavedAs editor={editor} fileName={file.file} />
      {missing.length > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'warning.main' }}>
          {`Not in your spell file, left out: ${missing.join(', ')}.`}
        </Typography>
      )}
      <Diff p={p} editor={editor} choices={choices} onOverwrite={overwrite} />
    </Box>
  )
}

/** Save as new set, Overwrite, and the closest saved set's difference, for the file the workbench shows. */
export default function SuggestedSave(p: SaveProps): JSX.Element | null {
  const { reply, file } = useWorkbenchFile()
  if (reply === null) return null
  if (file === undefined) {
    return (
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 1 }} data-testid="spell-suggest-save-none">
        No character file with saved sets was found, so there is nothing to save into yet.
      </Typography>
    )
  }
  return <SaveBox key={p.set.kind} p={p} file={file} names={reply.names} />
}
