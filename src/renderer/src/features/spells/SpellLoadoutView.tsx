// spells/SpellLoadoutView.tsx — WHAT SHOULD I HAVE UP, AND WHAT SHOULD I HAVE MEMMED
// (docs/plans/spell-upgrades-and-loadout.md §4.3).
//
// The fork user's question 1, verbatim: *"allow the person to know the best set of buff spells they
// can use given their combined classes to maximize stats/resists/hp/atk/etc"*, and his goal 5,
// *"recommend a DMG/combat set"* - which this tab did not answer at all until 2026-09-10, when the
// report was *"loadout tab is ugly, and it's missing the damage set it only shows buff?"*
//
// ── TWO SETS, TWO ENGINES, AND THE SPLIT IS NOT COSMETIC ──────────────────────────────────────
//
// BUFFS are a conflict problem: they occupy slots on your character, they contest each other, and
// the work is deciding which of two that cannot both stand is worth more. `buildLoadout` does that
// against the game's own stacking rules.
//
// DAMAGE spells contest nothing - you cast a nuke and it is gone - so none of that machinery
// applies, and `combatSet` spends eight gems on the Leveling tab's existing ranking instead.
// `shared/spellLoadout.ts` carries both arguments in full.
//
// ── REJECTED BUFFS STAY ON SCREEN, AND THAT IS THE FEATURE ────────────────────────────────────
//
// A recommender that silently drops things teaches nobody anything, and the interesting half of a
// conflict is not "these two collide" - it is WHAT THE LOSER WAS CARRYING THAT THE WINNER IS NOT.
// The fork user's own example is exactly that shape: Spirit of Bih`Li grants movement speed AND
// `Increase Attack by 15`, so taking Spirit of Wolf over it silently costs the ATK. So every
// rejection names its winner and lists what it took with it.
//
// ── AND THE PANEL SAYS HOW SURE IT IS, PER PAIR ───────────────────────────────────────────────
//
// `exact` means the player's own `spells_us.txt` answered and the verdicts are the game's rules.
// `flagged` means it could not, so two spells were called conflicting because they state the SAME
// STAT in the committed catalog - a true statement about the wiki's own words, and NOT a stacking
// verdict. It cannot say which wins, cannot see a blocking directive, does not know a bard song
// stacks alongside a spell, and will flag pairs the game runs together happily.
//
// THE HEADER USED TO PICK ONE OF THOSE WORDS FOR THE WHOLE TAB and picked the weaker one whenever a
// single candidate went unmatched - which on the owner's own trio was 1 name in 76, so every verdict
// on screen was labelled a guess. `LoadoutSet.read` is the tally now and each row carries its own
// pair's tier; the header states the count rather than choosing a word for a mixed answer.
//
// NOTHING HERE FILTERS OR SORTS (ruling 4): `loadoutCandidates`, `buildLoadout` and `combatSet` do
// all of it, in `src/shared`, node-tested and with no React anywhere near them.

import { type JSX, useCallback, useMemo, useState } from 'react'
import { Alert, Box, Chip, Divider, Stack, Tab, Tabs, Typography } from '@mui/material'
import {
  COMBAT_TABLES,
  buffTotals,
  combatSet,
  loadoutSides,
  type CombatSet,
  type LoadoutSet
} from '@shared/spellLoadout'
import { bestSpellsAt, defaultSorts } from '@shared/bestSpells'
import { utilitySet, type UtilitySet } from '@shared/spellUtilitySet'
import { observedRankRow } from '@shared/spellRanks'
import { effectiveSpellRank } from '@shared/spellScale'
import { levelCapNow } from '@shared/eraScope'
import type { CharacterSnap } from '@shared/characterTypes'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useModule } from '../../lib/useModule'
import SpellTierSlider from './SpellTierSlider'
import { CastSection, PetSection, RejectRow, TINY_CHIP, UtilitySection } from './LoadoutRows'
import LoadoutKeep, { othersWhoCast } from './LoadoutKeep'
import LoadoutClasses, { useLoadoutClasses } from './LoadoutClasses'
import BuffStatsPanel from './BuffStatsPanel'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useLoadoutViews } from './useLoadoutViews'
import { useSeenConflicts } from './useSeenConflicts'
import { useLoadoutPool, type LoadoutPool } from './useLoadoutPool'
import LoadoutParty from './LoadoutParty'

/** A player has eight gems. Neither set trims to fit; they report what they want. */
const GEMS = 8

/**
 * The level the magnitudes are read at when the log has not named one: the level cap today (50, 55
 * from Rulers of Kunark; `eraScope.levelCapNow`), read at each render rather than held in a constant.
 *
 * A level-scaling formula needs a caster level to produce a number, and the cap is the highest level
 * the server allows - so an unknown level reads a buff at its strongest rather than at its
 * weakest. That errs toward showing a spell at its best, which for a "what should I keep up"
 * recommendation is the direction that misleads least: it never talks a player OUT of a buff on the
 * strength of a figure the app guessed low.
 */
const assumedLevel = levelCapNow

/**
 * THE BUFF HEADER, AND THE SENTENCE THAT DECIDES WHETHER THIS TAB IS HONEST.
 *
 * The three tiers do not get three shades of one sentence. The flagged one says plainly that it is
 * a statement about the catalog's words and not a stacking verdict, because a reader who took it
 * for one would drop buffs the game is happy to run together. The MIXED one says how many of each,
 * which is the honest answer for a set where the client file answered for most and not all.
 */
function SetHeader({ set, classes }: { set: LoadoutSet; classes: string }): JSX.Element {
  const { certainty, read } = set
  const sentence =
    certainty === 'exact'
      ? "Conflicts are the game's own rules, read from your EverQuest spell file."
      : certainty === 'mixed'
        ? `Your EverQuest spell file answered for ${String(read.exact)} of these ${String(read.total)} spells, and those verdicts are the game's own rules. The remaining ${String(read.total - read.exact)} are marked "probably contests": that means only that two spells state the same stat in the catalog, which is not a stacking verdict.`
        : 'Without your EverQuest spell file these are spells that state the SAME stat, which is not a stacking verdict - the game may well run some of them together. Which one wins needs that file.'
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
        <Typography variant="h6">Buff set</Typography>
        <Chip
          size="small"
          data-testid="loadout-certainty"
          data-certainty={certainty}
          color={certainty === 'exact' ? 'success' : certainty === 'mixed' ? 'info' : 'default'}
          variant="outlined"
          label={certainty === 'mixed' ? `${String(read.exact)}/${String(read.total)} exact` : certainty}
          sx={TINY_CHIP}
        />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {classes}
        </Typography>
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {sentence}
      </Typography>
    </Box>
  )
}

/** The buff half: the set, its two honesty chips, and every rejection with its cost. */
function BuffSection({
  set,
  classes,
  rankOf,
  pool
}: {
  set: LoadoutSet
  classes: string
  /** `max(observed, simulated)` for one spell - see `KeepRow`. */
  rankOf: (name: string) => number
  /** The group the set was picked from, and who casts each row - see `useLoadoutPool`. */
  pool: LoadoutPool
}): JSX.Element {
  const drawnFrom = pool.party.length === 0 ? classes : `${classes} + ${String(pool.party.length)} in group`
  return (
    <>
      <SetHeader set={set} classes={drawnFrom} />
      <LoadoutParty group={pool} />
      {set.keep.length === 0 ? (
        <Alert severity="info" data-testid="loadout-empty">
          No buff your classes can cast states a stat this app knows how to value yet.
        </Alert>
      ) : (
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', mb: 0.5 }}>
            <Typography variant="overline" sx={{ color: 'text.secondary' }}>
              Keep up ({String(set.gems)})
            </Typography>
            {/* With a group the gem count is each caster's own, and the blocks below say it. */}
            {pool.party.length === 0 && set.gems > GEMS && (
              <Chip
                size="small"
                color="warning"
                variant="outlined"
                data-testid="loadout-over-gems"
                label={`more than ${String(GEMS)} gems`}
                title="You have eight gems. This set is not trimmed to fit: which of them to carry is your call."
                sx={TINY_CHIP}
              />
            )}
            {/* A set that might not be the best set must never be presented as one. */}
            {!set.provenOptimal && (
              <Chip
                size="small"
                variant="outlined"
                data-testid="loadout-not-proven"
                label="not proven best"
                title="One group of conflicting buffs was too large to search exhaustively, so this is a good answer rather than a proven best one."
                sx={TINY_CHIP}
              />
            )}
          </Stack>
          <LoadoutKeep keep={set.keep} rankOf={rankOf} pool={pool} gems={GEMS} />
        </Box>
      )}

      {set.rejected.length > 0 && (
        <>
          <Divider />
          <Box data-testid="loadout-rejections">
            <Typography variant="overline" sx={{ color: 'text.secondary' }}>
              Left out, and why
            </Typography>
            <Stack>
              {set.rejected.map((r) => (
                <RejectRow key={r.name} r={r} casters={othersWhoCast(pool, r.name)} />
              ))}
            </Stack>
          </Box>
        </>
      )}
    </>
  )
}

/** Which set is on screen. Local to this view - see the tab bar for why it is not an app View. */
type LoadoutPane = 'buffs' | 'pet' | 'combat' | 'heals' | 'utility'

/** The four sets, as one value - they travel together into `Pane` and never apart. */
interface LoadoutSets {
  buffs: LoadoutSet
  /** The buffs that land on your pet (owner, 2026-11-15), solved apart: `loadoutSides`. */
  pet: LoadoutSet
  combat: CombatSet
  heals: CombatSet
  /** THE FOURTH (owner, 2026-09-12): the top rung of every line the other three did not place. */
  utility: UtilitySet
}

/**
 * WHICH SET IS DRAWN. Its own component because `SpellLoadoutView` is at this tree's
 * 100-line-per-function ceiling and the seam is the honest one: everything above it is wiring -
 * the level, the ranks, the three folds - and this is the one decision about what to show.
 */
function Pane({
  pane,
  sets,
  level,
  classes,
  rankOf,
  pool
}: {
  pane: LoadoutPane
  sets: LoadoutSets
  level: number
  classes: string
  rankOf: (name: string) => number
  pool: LoadoutPool
}): JSX.Element {
  if (pane === 'buffs') return <BuffSection set={sets.buffs} classes={classes} rankOf={rankOf} pool={pool} />
  if (pane === 'pet') return <PetSection set={sets.pet} rankOf={rankOf} />
  if (pane === 'utility') return <UtilitySection set={sets.utility} level={level} />
  if (pane === 'combat') {
    return (
      <CastSection
        title="Combat set"
        set={sets.combat}
        level={level}
        blurb="Ranked by the Leveling tab, then spent one table at a time: the best nuke, the best damage over time and the best area spell before any second pick. Three tables because they answer three different fights, and eight of one of them can only fight one. One gem per line: a rung you have outgrown is never picked over the one that replaced it."
        empty="None of your classes has a damage spell this app can put a figure on yet."
        testId="combat-set"
      />
    )
  }
  return (
    <CastSection
      title="Heal set"
      set={sets.heals}
      level={level}
      blurb="The same spend, over the healing tables: the best direct heal and the best heal over time before any second pick, one gem per line. A heal occupies no slot on you, so nothing here contests anything - unlike the buffs, which do."
      empty="None of your classes has a healing spell this app can put a figure on yet."
      testId="heal-set"
    />
  )
}

export default function SpellLoadoutView(): JSX.Element {
  const [pane, setPane] = useState<LoadoutPane>('buffs')
  // THE SIMULATE SLIDER (owner, 2026-09-10). It is the Spellbook's control, shared
  // (`SpellTierSlider`), and it means the same thing here: every spell read at AT LEAST this rank.
  const [tier, setTier] = useState(0)
  const data = useLevelUnlocks()
  // THE CLASSES ARE THE PLAYER'S TO PICK, following the log until they do - `LoadoutClasses`.
  const picked = useLoadoutClasses()
  const { combo } = picked
  const who = useModule<CharacterSnap>('character')
  // `LevelStatement` is the level plus WHICH line stated it and when; the magnitudes want the
  // number. Absent until the log has seen a level-up or your own `/who` row, which is the ordinary
  // state of a fresh log - see `assumedLevel`.
  const level = who?.level?.level ?? assumedLevel()
  // THE RANK YOU ACTUALLY HAVE, off the log (JOS-446), lifted to whatever the slider asks for -
  // `max(observed, simulated)`, which is the Leveling tab's own rule so the two cannot disagree.
  const ranks = useObservedSpellRanks()
  // The same rank as a tier, for the stats: a buff's STR and ATK grow with it (`statAtRank`).
  const tierOf = useCallback(
    (name: string) => effectiveSpellRank(observedRankRow(ranks, name)?.rank, tier),
    [ranks, tier]
  )
  // YOUR BUFFS, PLUS WHAT A GROUP-MATE CAN PUT ON YOU (Garrett, 2026-09-26) - `useLoadoutPool`.
  const pool = useLoadoutPool(data.spells, combo.resolved, level, tierOf)
  const { candidates } = pool
  const rankOf = useCallback(
    (name: string) => Math.max(observedRankRow(ranks, name)?.rank ?? 0, tier, 1),
    [ranks, tier]
  )
  // A recourse buff stacks as its recourse row, not as the debuff it rides on (`stackAs`).
  const names = useMemo(() => candidates.map((c) => c.stackAs ?? c.name), [candidates])
  const views = useLoadoutViews(names)
  // The player's own conflict map: pairs the logs show blocking split the set in both tiers.
  const seen = useSeenConflicts(data.spells)
  const sides = useMemo(() => {
    // The views arrive after the candidates do, so the candidate list is rebuilt with them attached
    // rather than the optimizer being asked to reach for a second source.
    const withViews = candidates.map((c) => {
      const view = views.get(c.stackAs ?? c.name)
      return view === undefined ? c : { ...c, view }
    })
    return loadoutSides(withViews, { worn: level, cast: level, seen })
  }, [candidates, views, level, seen])
  const { self: set, pet } = sides
  const hasPet = pet.keep.length + pet.rejected.length > 0
  const shown: LoadoutPane = pane === 'pet' && !hasPet ? 'buffs' : pane
  // THE TWO CAST SETS, over the Leveling tab's own ranking so the surfaces can never disagree about
  // which nuke is better. `defaultSorts()` is that tab's "best first" on every table, and
  // `bestSpellsAt` already applies the level and splits the era off - so these two have always had
  // the filter the buff half was missing.
  // The cast sets read the SAME two rank inputs, through the field `bestSpellsAt` already has for
  // them - so a nuke on the Combat pane and a buff on the Buffs pane are at the same rank.
  const ranked = useMemo(
    () => bestSpellsAt(data, combo, level, { sorts: defaultSorts(), observed: ranks, simulate: tier }),
    [data, combo, level, ranks, tier]
  )
  const combat = useMemo(() => combatSet(ranked.tabs, GEMS, COMBAT_TABLES.combat), [ranked])
  const heals = useMemo(() => combatSet(ranked.tabs, GEMS, COMBAT_TABLES.heals), [ranked])
  const totals = useMemo(() => buffTotals(set.keep), [set.keep])
  // THE FOURTH PANE reads what the first three placed, so a spell appears on exactly one.
  const utility = useMemo(() => {
    const buffs = [...set.keep, ...set.rejected, ...pet.keep, ...pet.rejected]
    const placed = new Set([...buffs, ...combat.picks, ...heals.picks].map((x) => x.name))
    return utilitySet(data.spells, combo.resolved, level, { placed })
  }, [data.spells, combo.resolved, level, set, pet, combat, heals])
  const sets = useMemo<LoadoutSets>(
    () => ({ buffs: set, pet, combat, heals, utility }),
    [set, pet, combat, heals, utility]
  )

  if (combo.resolved.length === 0) {
    return (
      <Stack spacing={2} sx={{ maxWidth: 900 }} data-testid="spell-loadout-view">
        <Typography variant="h6">Loadout</Typography>
        <LoadoutClasses state={picked} />
        <Alert severity="info" data-testid="loadout-no-combo">
          This tab needs to know which classes you are playing. Pick them above, or it fills in once
          the log has named your loadout.
        </Alert>
      </Stack>
    )
  }

  return (
    <Stack sx={{ maxWidth: 900 }} data-testid="spell-loadout-view">
      {/* THREE SETS, THREE TABS (owner, 2026-09-10: *"the loadout tab should have tabs for buff
          combat heals"*). They were stacked down one page, which put the combat set below a
          fifty-row rejection list nobody scrolls to. MUI `Tabs` directly rather than
          `components/AreaTabs`: that component routes the APP's views through `selectView`, and
          these three are one view's internal state. Same styling, so the two bars read alike. */}
      <Tabs
        value={shown}
        onChange={(_e, v: LoadoutPane) => setPane(v)}
        variant="standard"
        data-testid="loadout-panes"
        sx={{
          minHeight: 36,
          mb: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': { minHeight: 36, py: 0, textTransform: 'none' }
        }}
      >
        <Tab value="buffs" label={`Buffs (${String(set.gems)})`} data-testid="loadout-pane-buffs" />
        {hasPet && <Tab value="pet" label={`Pet (${String(pet.gems)})`} data-testid="loadout-pane-pet" />}
        <Tab value="combat" label={`Combat (${String(combat.picks.length)})`} data-testid="loadout-pane-combat" />
        <Tab value="heals" label={`Heals (${String(heals.picks.length)})`} data-testid="loadout-pane-heals" />
        <Tab value="utility" label={`Utility (${String(utility.count)})`} data-testid="loadout-pane-utility" />
      </Tabs>

      <LoadoutClasses state={picked} />
      {/* THE SLIDER, and a caption that says what it does NOT do - see `BuffStatsPanel`. */}
      <SpellTierSlider
        tier={tier}
        onTier={setTier}
        testId="loadout-tier-slider"
        note={
          shown === 'buffs' || shown === 'pet'
            ? 'buff stats grow 3% a rank; mana, duration and cast time improve too'
            : shown === 'utility'
              ? 'utility spells gain mana, duration and cast time; a charm or mez caps one level higher a rank'
              : 'damage and healing move; mana, duration and cast time move with them'
        }
      />

      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', pb: 4, mt: 1 }}>
        <Stack spacing={2} sx={{ flexGrow: 1, minWidth: 0 }}>
          <Pane pane={shown} sets={sets} level={level} classes={combo.resolved.join(' / ')} rankOf={rankOf} pool={pool} />
        </Stack>
        {/* THE SUMMARY RIDES BESIDE ALL THREE PANES. "What am I getting from my buffs" is the
            standing question whichever set you are reading, and it is the panel the slider is
            there to be dragged next to. */}
        <Box sx={{ width: 220, flexShrink: 0 }}>
          <BuffStatsPanel totals={totals} tier={tier} grouped={pool.party.length > 0} />
        </Box>
      </Stack>
    </Stack>
  )
}
