// spells/SpellLinesView.tsx - THE SPELL SETS TAB (fork #13; view id `spellLines`, once "Lines").
//
// A player's ask (2026-11-29): after a reincarnation, finding the most recent buffs and damage
// spells takes too long; "just a reference with the spell lines showing the most recent spells you
// can memorize". Pick the classes (the picker and pin the Loadout tab had, `LoadoutClasses`, so a
// stored pin carries over) and a level (your level from the log by default).
//
// THE SUGGESTED SET COMES FIRST (owner, 2026-11-30: "sure spell sets", asked "Rename the tab 'Spell
// sets', with the suggested set on top and the newest-version list below it?"): what the player
// wants is "at level 23, what are the best buff spells I can use". So the first pane is the
// suggested set per kind (`SuggestedSpellSet.tsx`), and below it, under its own heading, the
// reference it picks from: every line's top rung, with the rung after it and when. The second pane
// lists the sets the game has saved (`SavedSpellSets.tsx`). The view id stays `spellLines`: the
// last view is persisted by id, and the overlay and tests name it.
//
// THE LOADOUT TAB FOLDED IN (owner, 2026-11-30: "to me loadout and spell set should be combined into
// 1 no?"). Its sets are the suggested set's (Pet, the group, the totals, figures, Simulate upgrade:
// SuggestedSpellSet.tsx, SuggestedBuffSide.tsx); a stored `spellLoadout` view opens this one.
//
// NOTHING HERE FILTERS OR SORTS (ruling 4): `spellLineReference` in src/shared does all of it,
// node-tested in tests/spellLineRef.test.mts. Plan: docs/community/plans/2026-11-29-spell-sets.md.

import { type JSX, useEffect, useMemo } from 'react'
import { Alert, Box, Chip, Divider, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { spellLineReference, type LineRefPick } from '@shared/spellLineRef'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { SpellTooltip } from '../../lib/SpellCard'
import LoadoutClasses, { useLoadoutClasses } from './LoadoutClasses'
import { TINY_CHIP } from './LoadoutRows'
import SpellIcon from './SpellIcon'
import SavedSpellSets from './SavedSpellSets'
import SuggestedSpellSet from './SuggestedSpellSet'
import { bumpLinesClasses, setLinesTypedLevel } from './spellLinesPicks'
import { setSpellSetsView, useSpellSetsView, type SpellSetsPane } from './spellSetsViewPicks'
import { useSpellSetLevel } from './useSpellSetSuggestInputs'

/** One line's top rung: icon, name, level, who casts it, the line, and the next stop. */
function LineRow({ p, casters }: { p: LineRefPick; casters: number }): JSX.Element {
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      data-testid="spell-lines-pick"
      data-spell={p.name}
      data-category={p.category}
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.35 }}
    >
      <SpellIcon iconId={p.iconId} />
      <SpellTooltip name={p.name} placement="right">
        <Typography variant="body1" sx={{ fontWeight: 600, minWidth: 190 }}>
          {p.name}
        </Typography>
      </SpellTooltip>
      <Chip size="small" variant="outlined" label={`L${String(p.gainedAt)}`} sx={TINY_CHIP} />
      {casters > 1 && <Chip size="small" variant="outlined" label={p.classes.join(' / ')} sx={TINY_CHIP} />}
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-lines-line">
        {p.line ?? 'not part of a line'}
      </Typography>
      {p.next !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="spell-lines-next">
          next: {p.next.name} at {p.next.cls} {String(p.next.level)}
        </Typography>
      )}
    </Stack>
  )
}

/** The level box: the log's level until the player types another, and a chip to go back. */
function LevelPicker({
  level,
  mine,
  cap,
  onLevel
}: {
  level: number
  mine: number
  cap: number
  onLevel: (next: number | null) => void
}): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
      <TextField
        size="small"
        type="number"
        label="Level"
        value={level}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10)
          if (Number.isFinite(n)) onLevel(Math.min(Math.max(n, 1), cap))
        }}
        slotProps={{ htmlInput: { min: 1, max: cap, 'data-testid': 'spell-lines-level' } }}
        sx={{ width: 110 }}
      />
      {level !== mine && (
        <Chip
          size="small"
          variant="outlined"
          color="warning"
          label={`use my level (${String(mine)})`}
          data-testid="spell-lines-my-level"
          onClick={() => onLevel(null)}
        />
      )}
    </Stack>
  )
}

/** The first pane: the classes and level, the suggested set, then the newest rung of each line. */
function LinesPane(): JSX.Element {
  const data = useLevelUnlocks()
  const picked = useLoadoutClasses()
  const classes = picked.combo.resolved
  // The typed level, else the log's, else the cap, never above the cap: the rule Fill and the
  // Spell set overlay's feed read too (spellSetLevel.ts). The typed level and a class change are
  // shared with them (spellLinesPicks.ts).
  const { level, mine, cap } = useSpellSetLevel()
  const classesKey = classes.join('/')
  useEffect(() => {
    bumpLinesClasses()
  }, [classesKey])
  const { linesOnly } = useSpellSetsView()
  const setLinesOnly = (next: boolean): void => setSpellSetsView({ linesOnly: next })
  const ref = useMemo(
    () => spellLineReference(data.spells, classes, level, { cap, linesOnly }),
    [data.spells, classes, level, cap, linesOnly]
  )
  return (
    <Stack data-testid="spell-lines-pane">
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        The best spells to memorize at a level, for the classes you play. The suggested set and the
        list under it follow the classes and level picked here.
      </Typography>
      <LoadoutClasses state={picked} />
      <LevelPicker level={level} mine={mine} cap={cap} onLevel={setLinesTypedLevel} />
      {classes.length === 0 ? (
        <Alert severity="info" data-testid="spell-lines-no-classes">
          Pick your classes above, or this fills in once the log has named your loadout.
        </Alert>
      ) : (
        <>
          <SuggestedSpellSet classes={classes} />
          <Divider sx={{ my: 1.5 }} />
          <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
            <Typography variant="h6" data-testid="spell-lines-heading">
              Newest version of each spell line
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {String(ref.count)} spells at level {String(level)}
            </Typography>
          </Stack>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
            The reference the suggested set picks from: the newest spell of each line you can
            memorize at this level, by job. A spell one of your classes has replaced with a newer one
            is left out, even if another of your classes would still use it. Each row says the next
            spell in its line and the level you get it.
          </Typography>
          <Chip
            label="Only spells in a line"
            data-testid="spell-lines-only-lines"
            color={linesOnly ? 'primary' : 'default'}
            variant={linesOnly ? 'filled' : 'outlined'}
            onClick={() => setLinesOnly(!linesOnly)}
            title="Hide spells that are not part of any spell line the app knows (one-off spells)."
            sx={{ alignSelf: 'flex-start', mb: 1 }}
          />
          {ref.count === 0 ? (
            <Alert severity="info" data-testid="spell-lines-empty">
              No spell for these classes at this level yet.
            </Alert>
          ) : (
            ref.groups.map((g) => (
              <Box key={g.role} sx={{ mb: 1 }}>
                <Typography variant="overline" sx={{ color: 'text.secondary' }} data-testid="spell-lines-group">
                  {g.label} ({String(g.picks.length)})
                </Typography>
                <Stack>
                  {g.picks.map((p) => (
                    <LineRow key={p.name} p={p} casters={ref.casters} />
                  ))}
                </Stack>
              </Box>
            ))
          )}
        </>
      )}
    </Stack>
  )
}

/**
 * Two panes: the suggested set with the reference under it, and the sets the game has saved. MUI
 * `Tabs` directly, as the Loadout tab did: these are one view's own state, not app views. The pane
 * ids and test ids keep their first names (`lines`, `sets`).
 */
export default function SpellLinesView(): JSX.Element {
  // The open pane outlives the tab (owner, 2026-12-01; spellSetsViewPicks.ts).
  const { pane } = useSpellSetsView()
  return (
    <Stack sx={{ maxWidth: 900, pb: 4 }} data-testid="spell-lines-view">
      <Tabs
        value={pane}
        onChange={(_e, v: SpellSetsPane) => setSpellSetsView({ pane: v })}
        data-testid="spell-lines-panes"
        sx={{
          minHeight: 36,
          mb: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': { minHeight: 36, py: 0, textTransform: 'none' }
        }}
      >
        <Tab value="lines" label="Suggested set" data-testid="spell-lines-pane-lines" />
        <Tab value="sets" label="Saved spell sets" data-testid="spell-lines-pane-sets" />
      </Tabs>
      {pane === 'lines' ? <LinesPane /> : <SavedSpellSets />}
    </Stack>
  )
}
