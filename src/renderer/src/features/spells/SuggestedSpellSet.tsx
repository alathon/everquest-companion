// spells/SuggestedSpellSet.tsx - A SUGGESTED SET TO MEMORIZE BY HAND (fork #13, P1).
//
// The owner (2026-11-29): "he wants to be able to say 'givve me the best Reincarnate buff set' or
// something and it give me the best for his level", "and also he wants it to recommend so he can
// manually pick it". On the Lines tab, for its classes and level: pick Buffs, Heals or Combat and
// the best spells for the gems a set holds are listed, best first, with a Copy as text. A saved
// set can be laid beside the suggestion (owner, 2026-11-30: "it should try to put the same spells
// across from each other or something, and dim them or something so they are more obvious which
// ones are different"): the same spell across from each other and dimmed, an older rung across
// from its newer one ("older rung: upgrade to X"), and what only one side holds on its own marked
// row. READ ONLY: nothing is written to the game.
//
// Owner, 2026-11-30: the newest rung always takes the gem, and a gem whose older rung the log saw
// at a rank that beats it says so ("Older Frost Shock at rank IV hits harder: upgrade Ice Shock"),
// here and in the compare. "Show ranks" (one setting with the overlay's footer toggle,
// useSpellSetShowRanks.ts) puts "(rank IV)" after a name in Copy as text. The Undead box lets
// undead-only nukes compete for damage gems; it is shared with the overlay (spellLinesPicks.ts).
//
// THE LOADOUT TAB FOLDED IN (owner, 2026-11-30: "loadout and spell set should be combined into 1").
// The chips are Buffs / Heals / Combat / Pet (Pet when the classes have a pet buff); a cast gem shows
// its figures (dmg · dps · mana, or heal · hps · mana); Buffs and Pet carry the totals panel, the
// stacking line, the group's share and the left-out list; Buffs has the group strip; every kind has
// Simulate upgrade (figures and totals only). Those pieces are in SuggestedBuffSide.tsx.
//
// NOTHING HERE RANKS OR FILTERS (ruling 4): `suggestSpellSet`, `pairSavedWithSuggested` and
// `savedSetChoices` in src/shared/spellSetSuggest.ts, node-tested in tests/spellSetSuggest.test.mts.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import type { SpellSetFiles } from '@shared/spellSetsFile'
import {
  gemFiguresText,
  knownSpells,
  pairSavedWithSuggested,
  pairingSummary,
  savedSetChoices,
  suggestSpellSet,
  suggestPaneKinds,
  suggestStackNames,
  suggestedSetText,
  upgradeHintText,
  type OlderGem,
  type SpellSetPair,
  type SuggestPaneKind,
  type SuggestedGem,
  type SuggestedSet
} from '@shared/spellSetSuggest'
import { useModule } from '../../lib/useModule'
import { SpellTooltip } from '../../lib/SpellCard'
import { TINY_CHIP } from './LoadoutRows'
import SpellIcon from './SpellIcon'
import { useLoadoutViews } from './useLoadoutViews'
import { useSeenConflicts } from './useSeenConflicts'
import { useSpellSets } from '../leveling/useSpellSets'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { setLinesUndead, useLinesPicks } from './spellLinesPicks'
import { useSpellSetShowRanks } from './useSpellSetShowRanks'
import { hasPetBuffs } from '@shared/spellSetBuffSide'
import { BuffSideDetails, SetControls, WithTotals } from './SuggestedBuffSide'
import { useLoadoutGroup } from './useLoadoutGroup'
import { casterChipSx, paintOf } from './partyPaint'

interface SuggestProps {
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  cap: number
}

/** One gem: its number, icon, name, level, why it is here, its line, and a cast gem's figures. */
function GemRow({ g, n, paint }: { g: SuggestedGem; n: number; paint?: (caster: string) => string }): JSX.Element {
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      data-testid="spell-suggest-gem"
      data-spell={g.name}
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.25 }}
    >
      <Typography variant="body2" sx={{ color: 'text.secondary', width: 22, textAlign: 'right' }}>
        {`${String(n)}.`}
      </Typography>
      <SpellIcon iconId={g.iconId} />
      <SpellTooltip name={g.name} placement="right">
        <Typography variant="body1" sx={{ fontWeight: 600, minWidth: 190 }}>
          {g.name}
        </Typography>
      </SpellTooltip>
      <Chip size="small" variant="outlined" label={`L${String(g.level)}`} sx={TINY_CHIP} />
      {g.seen === false && (
        <Chip
          size="small"
          color="warning"
          variant="outlined"
          label="not seen in your spellbook"
          data-testid="spell-suggest-unseen"
          title="The app reads no spellbook. It has not seen this spell memorized, cast or in one of your saved sets, so check your book before you plan on it."
          sx={TINY_CHIP}
        />
      )}
      {g.enemy === true && (
        <Chip size="small" variant="outlined" label="cast on enemy" title="You cast it on an enemy; this is what it gives you." sx={TINY_CHIP} />
      )}
      {(g.alsoBy ?? []).map((name) => (
        <Chip
          key={name}
          size="small"
          variant="outlined"
          data-testid="spell-suggest-also-by"
          label={`or ${name}`}
          title="They can cast it too."
          sx={{ ...TINY_CHIP, ...(paint === undefined ? {} : casterChipSx(paint(name))) }}
        />
      ))}
      <Typography variant="caption" sx={{ color: 'info.main' }}>
        {g.why}
      </Typography>
      {g.figures !== undefined && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }} data-testid="spell-suggest-figures">
          {gemFiguresText(g.figures)}
        </Typography>
      )}
      {g.line !== undefined && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {g.line}
        </Typography>
      )}
      {g.upgrade !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-upgrade">
          {upgradeHintText(g.name, g.upgrade)}
        </Typography>
      )}
    </Stack>
  )
}

/** A cell's look: dimmed when both sides hold the spell, marked when only one side does. */
const CELL = { px: 1, py: 0.25, borderLeft: 3, borderColor: 'transparent', minWidth: 0 } as const
const SAME_CELL = { ...CELL, opacity: 0.45 } as const
const ONLY_CELL = (color: string): Record<string, unknown> => ({ ...CELL, borderColor: color, bgcolor: 'action.hover' })

/** A saved gem's newer rung, in words: on the row across from it, or on its own when not suggested. */
function OlderNote({ o, paired }: { o: OlderGem; paired: boolean }): JSX.Element {
  return (
    <Typography variant="caption" component="div" sx={{ color: 'warning.main' }} data-testid="spell-suggest-older">
      {paired
        ? `older rung: upgrade to ${o.newest} (L${String(o.newestLevel)})`
        : `older rung: ${o.newest} (L${String(o.newestLevel)}) replaces it`}
      {o.upgrade !== undefined && (
        <Typography component="span" variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-upgrade">
          {`. ${upgradeHintText(o.newest, o.upgrade)}`}
        </Typography>
      )}
    </Typography>
  )
}

/** One spell name in a cell, with its card on hover. */
function CellName({ name, iconId }: { name: string; iconId?: number }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
      {iconId !== undefined && <SpellIcon iconId={iconId} />}
      <SpellTooltip name={name} placement="right">
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
          {name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The empty side of a row only one side holds. */
function EmptyCell(): JSX.Element {
  return (
    <Typography variant="body2" sx={{ ...CELL, color: 'text.disabled' }} data-empty="1">
      -
    </Typography>
  )
}

/** One row of the side by side: your gem on the left, the suggested gem on the right. */
function PairRow({ r }: { r: SpellSetPair<SuggestedGem> }): JSX.Element {
  const leftSx = r.kind === 'same' ? SAME_CELL : r.kind === 'yours' ? ONLY_CELL('error.light') : { ...CELL, borderColor: 'warning.main' }
  const rightSx = r.kind === 'same' ? SAME_CELL : r.kind === 'suggested' ? ONLY_CELL('success.main') : CELL
  return (
    <Box
      sx={{ display: 'contents' }}
      data-testid="spell-suggest-compare-pair"
      data-kind={r.kind}
      data-saved={r.saved ?? ''}
      data-suggested={r.suggested?.name ?? ''}
    >
      {r.saved === undefined ? (
        <EmptyCell />
      ) : (
        <Box sx={leftSx}>
          <CellName name={r.saved} />
          {r.older !== undefined && <OlderNote o={r.older} paired={r.kind === 'older'} />}
        </Box>
      )}
      {r.suggested === undefined ? (
        <EmptyCell />
      ) : (
        <Box sx={rightSx}>
          <CellName name={r.suggested.name} iconId={r.suggested.iconId} />
        </Box>
      )}
    </Box>
  )
}

/**
 * Pick a saved set and see it beside the suggestion (owner, 2026-11-30): the same spell across from
 * each other and dimmed, an older rung across from its newer one, what only one side has marked.
 */
function CompareSaved({
  classes,
  level,
  cap,
  data,
  reply,
  me,
  set
}: SuggestProps & { reply: SpellSetFiles | null; me?: string; set: SuggestedSet }): JSX.Element | null {
  const [key, setKey] = useState('')
  const ranks = useObservedSpellRanks()
  const choices = useMemo(() => savedSetChoices(reply, me), [reply, me])
  const picked = choices.find((c) => c.key === key)
  const pairing = useMemo(
    () =>
      picked === undefined ? null : pairSavedWithSuggested(picked.spells, set.gems, data.spells, { classes, level, cap, ranks }),
    [picked, set.gems, data.spells, classes, level, cap, ranks]
  )
  if (choices.length === 0) return null
  return (
    <Box sx={{ mt: 1 }} data-testid="spell-suggest-compare">
      <TextField
        select
        size="small"
        label="Compare a saved set"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        sx={{ minWidth: 320 }}
        slotProps={{ htmlInput: { 'data-testid': 'spell-suggest-compare-set' } }}
      >
        {choices.map((c) => (
          <MenuItem key={c.key} value={c.key}>
            {c.label}
          </MenuItem>
        ))}
      </TextField>
      {pairing !== null && picked !== undefined && (
        <Box sx={{ mt: 1 }} data-testid="spell-suggest-compare-result">
          <Typography variant="body2" data-testid="spell-suggest-compare-summary">
            {`${pairingSummary(pairing)}.`}
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              columnGap: 2,
              rowGap: 0.25,
              mt: 0.5,
              maxWidth: 900
            }}
          >
            <Typography variant="overline" noWrap sx={{ color: 'text.secondary', px: 1 }} data-testid="spell-suggest-compare-yours">
              {`Your set: ${picked.label}`}
            </Typography>
            <Typography variant="overline" noWrap sx={{ color: 'text.secondary', px: 1 }}>
              {`Suggested ${set.label.toLowerCase()}`}
            </Typography>
            {pairing.pairs.map((r, i) => (
              <PairRow key={`${r.kind}|${r.saved ?? ''}|${r.suggested?.name ?? ''}|${String(i)}`} r={r} />
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

/** The suggested list for one kind, with its Copy as text; on Buffs and Pet, what stands around it. */
function SuggestedList({
  set,
  classes,
  level,
  paint
}: {
  set: SuggestedSet
  classes: readonly ClassAbbr[]
  level: number
  paint: (caster: string) => string
}): JSX.Element {
  const [showRanks, setShowRanks] = useSpellSetShowRanks()
  const details =
    set.buffs === undefined ? null : (
      <BuffSideDetails side={set.buffs} paint={paint} gem={(g, n, caster) => <GemRow key={`${caster}|${g.name}`} g={g} n={n} paint={paint} />} />
    )
  if (set.gems.length === 0) {
    // With a group, what they keep up on you still shows when you cast nothing yourself.
    return (
      <Box>
        <Alert severity="info" data-testid="spell-suggest-empty">
          No {set.label.toLowerCase()} spell for these classes at this level that the app can rank.
        </Alert>
        {(set.buffs?.group.length ?? 0) > 0 && details}
      </Box>
    )
  }
  return (
    <Box data-testid="spell-suggest-list" data-kind={set.kind}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {`${String(set.gems.length)} of ${String(set.gemCount)} gems, best first${set.more > 0 ? `; ${String(set.more)} more did not fit` : ''}${(set.unseen ?? 0) > 0 ? `; ${String(set.unseen)} not seen in your spellbook` : ''}.`}
        </Typography>
        <Button
          size="small"
          data-testid="spell-suggest-copy"
          onClick={() => void navigator.clipboard.writeText(suggestedSetText(set, classes, level, showRanks))}
        >
          Copy as text
        </Button>
        <FormControlLabel
          data-testid="spell-suggest-show-ranks"
          title="Put the rank the log saw after a spell's name, as in Frost Shock (rank IV), in Copy as text and on the Spell set overlay. The overlay's Rank button is the same setting."
          control={
            <Checkbox
              size="small"
              checked={showRanks}
              onChange={(e) => setShowRanks(e.target.checked)}
            />
          }
          label={<Typography variant="body2">Show ranks</Typography>}
        />
      </Stack>
      {set.gems.map((g, i) => (
        <GemRow key={g.name} g={g} n={i + 1} paint={paint} />
      ))}
      {details}
    </Box>
  )
}

const BLURB: Record<SuggestPaneKind, string> = {
  buff: 'The buffs worth the most that can all stand at once under the game\'s stacking rules, best first, with what they add up to beside them. Pet buffs are under Pet.',
  pet: 'The buffs that land on your pet, solved apart from yours: they sit in the pet\'s slots, contest only each other, and are not in your totals.',
  heal: "The Leveling tab's ranking, spent one table at a time: the best direct heal and the best heal over time before any second pick.",
  damage:
    "Everything a fight needs, since sets cannot be switched in combat: the best nuke, damage over time and area spell, then a slow, malo, cripple, dispel, cure, haste, regen, heal and pet where your classes have them, then more damage."
}

/** The game folder's saved sets, read once when the section opens (read only). */
function useSavedSetFiles(): SpellSetFiles | null {
  const [reply, setReply] = useState<SpellSetFiles | null>(null)
  useEffect(() => {
    let live = true
    void window.eq.spellSetFiles().then((r) => {
      if (live) setReply(r)
    })
    return () => {
      live = false
    }
  }, [])
  return reply
}

/** The chips and, once one is picked, its list and the compare. */
export default function SuggestedSpellSet(props: SuggestProps): JSX.Element {
  const { data, classes, level, cap } = props
  const [picked, setKind] = useState<SuggestPaneKind | null>(null)
  // Simulate upgrade (the Loadout tab's slider): figures and totals only, local to this pane.
  const [tier, setTier] = useState(0)
  const group = useLoadoutGroup()
  const paint = (caster: string): string => paintOf(group.colorOf(caster))
  const hasPet = useMemo(() => hasPetBuffs(data.spells, classes, level), [data.spells, classes, level])
  const kind = picked === 'pet' && !hasPet ? null : picked
  const reply = useSavedSetFiles()
  const me = useModule<CharacterSnap>('character')?.character?.name
  const logSets = useSpellSets()
  const ranks = useObservedSpellRanks()
  // What the log and your own saved sets show you have: a gem with no such evidence is flagged.
  const known = useMemo(
    () =>
      knownSpells({
        log: logSets,
        ranks,
        files: reply,
        me
      }),
    [logSets, ranks, reply, me]
  )
  const party = kind === 'buff' ? group.party : undefined
  const names = useMemo(
    () => (kind === 'buff' || kind === 'pet' ? suggestStackNames(data.spells, classes, level, party) : []),
    [kind, data.spells, classes, level, party]
  )
  const views = useLoadoutViews(names)
  const seen = useSeenConflicts(data.spells)
  // The Undead box, shared with the Spell set overlay's feed (spellLinesPicks.ts); off by default.
  const { undead } = useLinesPicks()
  const set = useMemo(
    () =>
      kind === null
        ? null
        : suggestSpellSet(data, classes, level, { kind, views, cap, known, ranks, undead, seen, party, simulate: tier }),
    [data, classes, level, kind, views, cap, known, ranks, undead, seen, party, tier]
  )
  return (
    <Box sx={{ mb: 1.5 }} data-testid="spell-suggest">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="overline" sx={{ color: 'text.secondary' }}>
          Suggested set
        </Typography>
        {suggestPaneKinds(hasPet).map((k) => (
          <Chip
            key={k.kind}
            size="small"
            label={k.label}
            data-testid={`spell-suggest-${k.kind}`}
            color={kind === k.kind ? 'primary' : 'default'}
            variant={kind === k.kind ? 'filled' : 'outlined'}
            onClick={() => setKind(kind === k.kind ? null : k.kind)}
            {...(k.kind === 'pet' ? { title: 'The buffs that land on your pet, solved apart from yours.' } : {})}
          />
        ))}
        <FormControlLabel
          data-testid="spell-suggest-undead"
          title="For a trip to an undead zone: let undead-only spells (Banish Undead and the like) compete for damage gems. Off, they are left out. The Spell set overlay follows this box."
          control={
            <Checkbox
              size="small"
              checked={undead}
              onChange={(e) => setLinesUndead(e.target.checked)}
            />
          }
          label={<Typography variant="body2">Undead</Typography>}
        />
      </Stack>
      {set !== null && (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 0.5 }}>
            {BLURB[set.kind]} Only spells the list below shows are picked, so nothing one of your classes
            has outgrown. Where the log saw an older rung at a rank that beats the newer one, the gem
            says to upgrade it. Memorize them in game by hand; the app changes nothing there.
          </Typography>
          <SetControls kind={set.kind} tier={tier} onTier={setTier} group={group} />
          <WithTotals set={set} tier={tier} grouped={(set.buffs?.group.length ?? 0) > 0}>
            <SuggestedList set={set} classes={classes} level={level} paint={paint} />
          </WithTotals>
          <CompareSaved {...props} reply={reply} me={me} set={set} />
        </>
      )}
    </Box>
  )
}
