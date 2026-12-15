// gear/BisView.tsx — THE BEST IN SLOT TAB (Malkil and the owner, 2026-11-24; plans/2026-11-24-bis-sheet.md,
// mockup v2 at https://claude.ai/artifact/AbgMQrf34tMdfGBqHpAu9k is the reference).
//
// IT OWNS THE LAYOUT AND THE CHOICES. The scoring is shared/planner/tierWeights.ts, the defaults
// tierDefaults.ts, the sheet bisSheet.ts; what is worn is the Gear tab's own join (`useGearCompare`,
// scaled to the tab's upgrade slider like every candidate), the classes are the area's shared pick (`useGearClasses`, with the Gear tab's
// "detected" chip), and the board is stored at `eq.gear.tiers`, where the Gear tab's BEST column
// reads it too. Named boards are `eq.gear.tierLists`, picked in the Start from menu (BisStartFrom.tsx).

import { useDeferredValue, useMemo, type JSX, type ReactNode } from 'react'
import { Box, Button, Chip, FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import { CLASS_ABBRS, type ClassAbbr } from '@shared/classCombo'
import { ITEM_UPGRADE_BASE, isAmplified, type ItemUpgradeState } from '@shared/itemUpgrade'
import { alignPairsToWorn, bisAdmits, defaultChipCaps, itemHasteCap, planBisSheet, readBisSheet, wornBySheet, type BisOptions, type BisPlan, type BisSheet } from '@shared/planner/bisSheet'
import { arrangementApplies, placementOf, withSwap, type BisArrangement } from '@shared/planner/bisArrange'
import type { GearRow } from '@shared/planner/gear'
import type { BisLocks } from '@shared/planner/bisLocks'
import type { OutsideStats } from '@shared/planner/statOutside'
import { skillModWorth } from '@shared/planner/skillModWorth'
import { attributeCaps, itemHasteRoom, type StatCaps } from '@shared/planner/statCaps'
import { activeChips, type TierChip, type TierSetup } from '@shared/planner/tierChips'
import { GUIDE_CREDIT } from '@shared/planner/tierDefaults'
import type { TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { classDisplayName } from '@shared/spellLevels'
import type { View } from '../../appViews'
import ChipMultiSelect from '../../components/ChipMultiSelect'
import DraftNumberField from '../../components/DraftNumberField'
import InfoTip from '../../lib/InfoTip'
import OutputKindLine from '../../components/OutputKindLine'
import BisCells, { type SheetLocks, type WornCell } from './BisCells'
import { EraFilterChip } from '../../components/EraFilterChip'
import { useEraView } from '../../lib/useEraFilter'
import { useBisWishes } from './useBisWishes'
import { ExcludedChip } from './BisExcluded'
import { LockedChip } from './BisLocked'
import BisTargets from './BisTargets'
import { AimPresets, AimSummary, ModeToggle } from './BisAims'
import { aimRows, aimSummary } from './bisAimText'
import { useAims, useMostPossible } from './useBisAims'
import { useReincarnationCap } from '../aa/useAaRanks'
import BisStartFrom from './BisStartFrom'
import { activeSetup, clampLevel, clampSpellHaste, typedLevel, typedNumber, withCleared, withPasted, withSplit, type BisPrefs } from './bisPrefs'
import { loadoutTotals, ownedCopies, totalsRows } from './bisText'
import { useExcludedItems, type ExcludedItems } from './excludedItems'
import { useLockedItems, type LockedItems } from './lockedItems'
import { collectionOnlyKeys } from './gearOwnership'
import { useEraHidden, useLeftOut, useGearClasses, useGearCompare, useGearIndex, useGearOwnership, useUpgradeState, type GearClasses, type GearCompareData } from './gearData'
import { wornCell } from './gearCompare'
import { scaleAll } from './gearFilter'
import TierBoard from './TierBoard'
import UpgradeSlider from './UpgradeSlider'
import { useAmbidexterity, useBisPrefs, useLoggedSkills, useObtainableGate, useTierModel } from './useBisData'
import { useOutsideStats } from './useOutsideStats'
import { levelCapNow } from '@shared/eraScope'
import { OBTAINABLE_MARGIN_MAX, clampObtainableMargin, reachText, type ObtainableReach } from '@shared/planner/bisObtainable'
import type { ProgressionSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { EMPTY_PROGRESSION } from '../leveling/progressionDelta'
import { useStatedLevel } from '../leveling/useStatedLevel'
import { useDeity } from '../character/useDeity'

const OBTAINABLE_TITLE =
  "Only items with a source within reach: the Level box or your highest level so far, whichever is higher, plus the levels beside the box. A source is the dropping mob's level (low end of a range), else its zone's lowest, else the rewarding quest's minimum level, else the highest level of the items the quest asks for. Crafted items, items no source states a level for, and worn or owned items always count; at the level cap everything does."
const MARGIN_TITLE = `Levels above your reach a source may sit and still count (0 to ${String(OBTAINABLE_MARGIN_MAX)}).`
const LIKE_FOR_LIKE = 'Every item, worn ones too, is scored at this tier, so the comparison is like for like.'
const AMBI_TITLE = 'The Ambidexterity AA raises your dual wield chance by 32% (eqlwiki), so an off-hand weapon counts more.'
const AMBI_FROM_AAS = 'Your Alt. Advancement ranks show Ambidexterity, so it counts. ' + AMBI_TITLE

const BUFFS_TITLE =
  "The buffs Spells > Spell sets suggests for these classes at the Level box's level (Buffs and Permanent), at the ranks your log has seen, fill your stat caps before gear does. Only the ones you can cast now count: in your spellbook (/outputfile spellbook, or seen in your log) and usable at your level at the rank you hold; hover the Race, AAs, buffs column for the ones left out and why. Gear past a cap counts a fifth after a reincarnation, nothing before one. Your race, classes and Innate Eminence always count."

/** "My buffs" (owner, 2026-12-12, "Count my buffs" until 2026-12-13's shorter top): on by default. */
function BuffsBox({ prefs, setPrefs }: { prefs: BisPrefs; setPrefs: (p: BisPrefs) => void }): JSX.Element {
  return (
    <FormControlLabel
      control={<Switch checked={prefs.countBuffs} onChange={(e) => setPrefs({ ...prefs, countBuffs: e.target.checked })} data-testid="bis-count-buffs" />}
      label="My buffs"
      title={BUFFS_TITLE}
      sx={{ mr: 0 }}
    />
  )
}

/** "Ambidexterity" ("I have Ambidexterity" until 2026-12-13): checked and fixed when the AA ranks show it, else the player's own box. */
function AmbidexterityBox({ prefs, setPrefs, ambi }: { prefs: BisPrefs; setPrefs: (p: BisPrefs) => void; ambi: { on: boolean; fromAas: boolean } }): JSX.Element {
  return (
    <FormControlLabel
      control={<Switch checked={ambi.on} disabled={ambi.fromAas} onChange={(e) => setPrefs({ ...prefs, ambidexterity: e.target.checked })} data-testid="bis-ambidexterity" />}
      label="Ambidexterity"
      title={ambi.fromAas ? AMBI_FROM_AAS : AMBI_TITLE}
      sx={{ mr: 0 }}
    />
  )
}

export interface BisViewProps {
  onOpenLoot?: (item: string) => void
}

/** What is worn in each cell (the dump's join), with the item data's row when it knows the item. */
function useWorn(compare: GearCompareData, state: ItemUpgradeState): { cells: Map<PlanSlotId, WornCell>; rows: GearRow[] } {
  return useMemo(() => {
    const cells = new Map<PlanSlotId, WornCell>()
    const rows: GearRow[] = []
    for (const [cell, host] of compare.equipped) {
      // At the slider's state, as the candidates are, with its own Amplification (gearCompare.ts `wornCell`).
      const worn = wornCell(host, compare.byKey, state)
      // What is worn gives its stats, except in Ammo (owner, 2026-12-13: "all ammo slot items give no stats when in ammo").
      if (worn.row !== undefined && cell !== 'AMMO') rows.push(worn.row)
      cells.set(cell, worn)
    }
    return { cells, rows }
  }, [compare, state])
}

/** The chips some item the player could wear states (the sheet's own row gate, `bisAdmits`): the rest are drawn faded. */
function useStated(rows: readonly GearRow[], model: TierModel, classes: readonly ClassAbbr[], gate: { admit: (r: GearRow) => boolean; listed: ((r: GearRow) => boolean) | undefined; held: ReadonlyMap<string, number>; deity: string | null; excluded: ReadonlySet<string> }): Set<TierChip> {
  return useMemo(() => {
    const out = new Set<TierChip>()
    for (const row of rows) {
      if (!bisAdmits(row, { classes, deity: gate.deity, admit: gate.admit, listed: gate.listed, held: gate.held, excluded: gate.excluded })) continue
      for (const [chip, v] of Object.entries(model.valuesOf(row))) if (v !== 0) out.add(chip as TierChip)
      if (row.skillMods?.some((m) => skillModWorth(m) !== undefined) === true) out.add('SKILL_MOD')
    }
    return out
  }, [rows, model, classes, gate.deity, gate.admit, gate.listed, gate.held, gate.excluded])
}

/** The Level box: what is typed shows as typed; each number typed is stored (clamped); an emptied box keeps the stored level and shows it again on leaving. */
function LevelInput({ level, onSet }: { level: number; onSet: (level: number) => void }): JSX.Element {
  return (
    <DraftNumberField
      size="small"
      label="Level"
      value={level}
      parse={typedLevel}
      onCommit={onSet}
      sx={{ width: 90 }}
      slotProps={{ htmlInput: { min: 1, max: levelCapNow(), 'data-testid': 'bis-level' } }}
    />
  )
}

/**
 * ONE GROUP OF THE TOOLBAR (owner, 2026-12-13: "clean up the top part so it uses less words"): related controls stay
 * together, and the toolbar wraps between groups before it wraps inside one; a group wider than the page still wraps
 * at its own gaps, so nothing scrolls sideways.
 */
function Group({ children, testId }: { children: ReactNode; testId?: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid={testId}>
      {children}
    </Stack>
  )
}

/** "Starting tiers for your classes are our reading of Almar's ...": the preset's credit, behind an info icon. */
function GuideCredit(): JSX.Element {
  return <InfoTip title={GUIDE_CREDIT} label={GUIDE_CREDIT} testId="bis-credit" />
}

/**
 * Obtainable, beside the Level box (owner, 2026-11-29: *"someone who's never been higher than level 10,
 * doesn't care about best in slot level 50 items"*), its margin box and the reach in use (*"Once
 * they've hit 50 the first time, it should always include gear up to that level"*), and "Use my level"
 * when the log has stated one that differs from the box: a click, never a silent overwrite.
 */
function ObtainableControls({ prefs, setPrefs, reach }: { prefs: BisPrefs; setPrefs: (p: BisPrefs) => void; reach: ObtainableReach }): JSX.Element {
  const prog = useModule<ProgressionSnap>('progression') ?? EMPTY_PROGRESSION
  const stated = useStatedLevel(prog)
  const mine = stated.level === null ? undefined : clampLevel(stated.level)
  return (
    <Group testId="bis-level-group">
      <LevelInput level={prefs.level} onSet={(level) => setPrefs({ ...prefs, level })} />
      {mine !== undefined && mine !== prefs.level && (
        <Chip size="small" variant="outlined" label={`Use my level (${String(mine)})`} title={stated.title || 'The level your log last stated'} data-testid="bis-use-my-level" onClick={() => setPrefs({ ...prefs, level: mine })} />
      )}
      {reach.fromPeak && reach.level !== mine && (
        <Chip
          size="small"
          color="warning"
          variant="outlined"
          label={`Use my highest (${String(reach.level)})`}
          title={`The board is worked out at level ${String(prefs.level)}: the HP a point of STA gives, the haste cap, the damage bonus and the buffs you can cast. Your log shows you have been level ${String(reach.level)}.`}
          data-testid="bis-use-my-highest"
          onClick={() => setPrefs({ ...prefs, level: reach.level })}
        />
      )}
      <FormControlLabel
        control={<Switch checked={prefs.obtainable} onChange={(e) => setPrefs({ ...prefs, obtainable: e.target.checked })} data-testid="bis-obtainable" />}
        label="Obtainable"
        title={OBTAINABLE_TITLE}
        sx={{ mr: 0 }}
      />
      {/* The reach in use rides on the box's hover ("Reach: every level (55, the level cap, the Level box)"). */}
      {prefs.obtainable && (
        <DraftNumberField
          size="small"
          label="+ levels"
          title={`${reachText(reach, prefs.obtainableMargin)}. ${MARGIN_TITLE}`}
          value={prefs.obtainableMargin}
          parse={(text) => typedNumber(text, clampObtainableMargin)}
          onCommit={(obtainableMargin) => setPrefs({ ...prefs, obtainableMargin })}
          sx={{ width: 80 }}
          slotProps={{ htmlInput: { min: 0, max: OBTAINABLE_MARGIN_MAX, 'data-testid': 'bis-obtainable-margin' } }}
        />
      )}
    </Group>
  )
}

function Controls({ prefs, setPrefs, classes, setup, reach, ambi, upgrade, children }: { prefs: BisPrefs; setPrefs: (p: BisPrefs) => void; classes: GearClasses; setup: TierSetup; reach: ObtainableReach; ambi: { on: boolean; fromAas: boolean }; upgrade: ReactNode; children?: ReactNode }): JSX.Element {
  return (
    <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 2, rowGap: 1 }} data-testid="bis-controls">
      <Group>
        <ModeToggle prefs={prefs} setPrefs={setPrefs} />
        <ChipMultiSelect options={CLASS_ABBRS} value={classes.classes} onChange={classes.set} label="Classes" placeholder="every class" optionLabel={classDisplayName} minWidth={190} testId="bis-classes" />
        {classes.offer !== null && (
          <Chip
            size="small"
            color="warning"
            variant="outlined"
            label={`detected: ${classes.offer.map(classDisplayName).join(', ')}`}
            data-testid="bis-class-offer"
            title="What the app currently infers you are running. Click to rank for it."
            onClick={classes.adopt}
          />
        )}
      </Group>
      {/* the item filters beside the classes: at 1280 px the toolbar is three rows, at 1600 px and up two */}
      <Group>
        <EraFilterChip tab="bis" later={!prefs.era} onLater={(later) => setPrefs({ ...prefs, era: !later })} />
        <FormControlLabel control={<Switch checked={prefs.owned} onChange={(e) => setPrefs({ ...prefs, owned: e.target.checked })} data-testid="bis-owned" />} label="Owned only" sx={{ mr: 0 }} />
        {children}
      </Group>
      <Group>
        <BisStartFrom prefs={prefs} setPrefs={setPrefs} setup={setup} />
        {prefs.preset === 'classes' && prefs.list === null && <GuideCredit />}
        {/* an action is a button, like Save as… beside it; an on/off filter is a switch (the visual review, 2026-12-12) */}
        <Button size="small" variant="outlined" title="Back to the preset's starting tiers" data-testid="bis-reset" onClick={() => setPrefs({ ...prefs, board: null, caps: {}, list: null })}>
          Reset board
        </Button>
      </Group>
      <ObtainableControls prefs={prefs} setPrefs={setPrefs} reach={reach} />
      <Group>
        <DraftNumberField
          size="small"
          label="Spell haste %"
          title="Haste your spells or buffs reliably give; item haste counts up to the cap."
          value={prefs.spellHaste}
          parse={(text) => typedNumber(text, clampSpellHaste)}
          onCommit={(spellHaste) => setPrefs({ ...prefs, spellHaste })}
          sx={{ width: 110 }}
          slotProps={{ htmlInput: { min: 0, max: 100, 'data-testid': 'bis-spell-haste' } }}
        />
        <AmbidexterityBox prefs={prefs} setPrefs={setPrefs} ambi={ambi} />
        <BuffsBox prefs={prefs} setPrefs={setPrefs} />
      </Group>
      {upgrade}
    </Stack>
  )
}

/**
 * THE SHEET AT THE SLIDER'S PLUS-STATE (owner, 2026-11-24: *"it's hard to compare when i have a +7 or
 * +10 and it's showing a +0 ... a slider like on the other gear pages ... calculates them at the
 * specific level i want ... apples to apples"*). Every candidate AND every worn item is scaled to the
 * same state (`scaleAll`, the Gear table's own scaling), so the cards, the hover and the totals compare
 * like with like. The model (units) stays measured at base, so the slider moves scores, not what S means.
 */
function useBisSheet(rows: readonly GearRow[], prefs: BisPrefs, { classes, deity, model, state, statCaps, outside, excluded, locked }: { classes: readonly ClassAbbr[]; deity: string | null; excluded: ReadonlySet<string>; locked: BisLocks; model: TierModel; state: ItemUpgradeState; statCaps: StatCaps; outside: OutsideStats }) {
  const { eraUnconfirmed } = useEraHidden()
  // The Era menu's releases bind every row, held, looted and worn too (`BisOptions.listed`; owner, 2026-12-14).
  const leftOut = useLeftOut(useEraView('bis', !prefs.era))
  const listed = useMemo(() => (leftOut === undefined ? undefined : (r: GearRow): boolean => !leftOut(r)), [leftOut])
  const ownership = useGearOwnership()
  const compare = useGearCompare(rows, ITEM_UPGRADE_BASE)
  // Only what the board is made of: a choice beside it (a target, the Target column) does not run the sheet again.
  const { preset, board, step, split, caps } = prefs
  const setup = useMemo(() => activeSetup({ preset, board, step, split, caps }, classes), [preset, board, step, split, caps, classes])
  const owned = useMemo(() => ownedCopies(ownership.map), [ownership.map])
  const collected = useMemo(() => collectionOnlyKeys(ownership.map), [ownership.map])
  // Current era here is the Recommended tab's rule: only a positive in-era (`eraUnconfirmed`); a held copy passes anyway (`bisAdmits`).
  // Obtainable (owner, 2026-11-29): a source within reach (the Level box or the highest level ever, plus the margin), crafted, or no stated level at all (`planner/bisObtainable`).
  const obtain = useObtainableGate(rows, { on: prefs.obtainable, level: prefs.level, margin: prefs.obtainableMargin, eraOnly: prefs.era })
  const admit = useMemo(() => {
    const era = (r: GearRow): boolean => !(prefs.era && eraUnconfirmed(r))
    const reach = obtain.admit
    return reach === undefined ? era : (r: GearRow) => era(r) && reach(r)
  }, [prefs.era, eraUnconfirmed, obtain.admit])
  const scaled = useMemo(() => scaleAll(rows, state), [rows, state])
  const worn = useWorn(compare, state)
  const hasteRoom = itemHasteRoom(prefs.level, prefs.spellHaste)
  const aims = useAims(prefs, outside, model)
  // Aiming for targets, the board's own caps step aside: the targets say how much of a stat is enough.
  const aiming = aims !== null
  const ranked = useMemo(() => (aiming ? { ...setup, caps: {} } : setup), [aiming, setup])
  const base = useMemo<BisOptions>(
    () => ({ rows: scaled, setup: ranked, model, classes, deity, admit, listed, owned: prefs.owned ? owned : undefined, held: owned, excluded, locked, hasteRoom, statCaps, outside: outside.total }),
    [scaled, ranked, model, classes, deity, admit, listed, owned, prefs.owned, excluded, locked, hasteRoom, statCaps, outside]
  )
  const plan = useMemo(() => planBisSheet(aims === null ? base : { ...base, aims }), [base, aims])
  const built = useMemo(() => readBisSheet(plan), [plan])
  const most = useMostPossible(base, aims, built.aim)
  const chosen = useMemo(() => alignPairsToWorn(built, (cell) => worn.cells.get(cell)?.row, model), [built, worn, model])
  const { sheet, applied } = useArranged(plan, chosen, prefs.arrangement)
  const hasteCap = itemHasteCap({ setup: ranked, hasteRoom })
  const totals = useMemo(() => {
    if (aims !== null) return aimRows(wornBySheet(sheet), worn.rows, { setup, outside, model, hasteCap, most, ...aims })
    return totalsRows(sheet.totals, loadoutTotals(worn.rows, model, setup.split, hasteCap), setup, { defaults: defaultChipCaps(statCaps), outside, buffs: loadoutTotals([{ stats: outside.buffStats }], model, setup.split), over: statCaps.STR?.over })
  }, [sheet, worn, model, setup, hasteCap, statCaps, outside, aims, most])
  const summary = aims === null ? null : aimSummary(sheet.aim, setup, aims.targets, most)
  return { setup, ranked, aims, summary, owned, collected, admit, listed, worn, sheet, chosen, applied, totals, hasteRoom, obtainNote: obtain.note, reach: obtain.reach }
}

/**
 * THE PLAYER'S ARRANGEMENT ON THE SHEET (owner, 2026-12-13; `planner/bisArrange.ts`): while it still fits the sheet's own
 * layout (`chosen`, pairs already on the worn side), the plan is read again with it, so the cards, their next five, the
 * hover and the totals follow it; otherwise the sheet's own layout. `applied` is the arrangement in force.
 */
function useArranged(plan: BisPlan, chosen: BisSheet, arrangement: BisArrangement | null): { sheet: BisSheet; applied: BisArrangement | null } {
  return useMemo(() => {
    if (!arrangementApplies(arrangement, chosen)) return { sheet: chosen, applied: null }
    const read = readBisSheet(plan, placementOf(arrangement, chosen))
    return read.arranged === undefined ? { sheet: chosen, applied: null } : { sheet: read, applied: arrangement }
  }, [plan, chosen, arrangement])
}

/**
 * THE LOCKS AND THE EXCLUDED ITEMS UNDO EACH OTHER, the newer word winning (owner, 2026-12-14; `planner/bisLocks.ts`):
 * locking an excluded item puts it back, excluding a locked item unlocks it. `excluded` is the Exclude buttons' door with
 * that in it; the Excluded chip's Put back needs none (an excluded item is never locked).
 */
function useLocks(rows: readonly GearRow[], excluded: ExcludedItems): { locks: SheetLocks; excluded: ExcludedItems; locked: LockedItems } {
  const locked = useLockedItems()
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows])
  return useMemo(() => {
    const rowOf = (key: string): GearRow | undefined => byKey.get(key)
    const locks: SheetLocks = {
      locks: locked.locks,
      blocked: locked.blocked,
      nameOf: (key) => rowOf(key)?.name ?? key,
      onUnlock: locked.unlock,
      onToggle: (cell, row) => {
        if (locked.locks[cell] === row.key) {
          locked.unlock(cell)
          return
        }
        if (excluded.keys.has(row.key)) excluded.toggle(row.key)
        locked.lock(cell, row, rowOf)
      }
    }
    const toggle = (key: string): void => {
      if (!excluded.keys.has(key)) locked.unlockItem(key)
      excluded.toggle(key)
    }
    return { locks, excluded: { ...excluded, toggle }, locked }
  }, [locked, excluded, byKey])
}

/** The summary line: slots filled and the total, which says what the player's arrangement changed in it, if anything. */
function summaryText(sheet: BisSheet, setup: TierSetup): string {
  const delta = sheet.arranged?.delta ?? 0
  const moved = delta === 0 ? '' : ` (your arrangement ${delta > 0 ? '+' : ''}${delta.toFixed(1)}: a weapon's ratio counts in the hands and Range, never in an Any slot)`
  const stats = activeChips(setup.split).filter((c) => setup.board[c] !== 'Off').length
  return `${String(sheet.filled)}/${String(sheet.cells.length)} slots filled · ${sheet.aim === undefined ? 'board total' : 'towards your targets'} ${sheet.total.toFixed(1)}${moved} · ${String(stats)} stats count`
}

export default function BisView({ onOpenLoot }: BisViewProps = {}): JSX.Element {
  const { rows, ready, refused } = useGearIndex()
  const classes = useGearClasses()
  const [prefs, setPrefs] = useBisPrefs()
  const upgrade = useUpgradeState()
  const plus = useDeferredValue(upgrade.state)
  // Ambidexterity raises the off hand's weight (the wiki's dual wield model): the AA ranks, else the box.
  const ambi = useAmbidexterity(prefs.ambidexterity)
  // The character's logged skills (largest stated) beat the cap tables for Dual Wield, Double and Triple Attack.
  const skills = useLoggedSkills()
  const model = useTierModel(rows, classes.classes, prefs.level, { ambidexterity: ambi.on, skills })
  const wishes = useBisWishes()
  const excludedItems = useExcludedItems()
  // A lock and an exclusion undo each other (`useLocks`): the cards' buttons go through it.
  const { locks, excluded, locked } = useLocks(rows, excludedItems)
  // The sheet follows a click on Exclude or a lock (it is searched again whole); the buttons and the Excluded chip answer at once.
  const excludedKeys = useDeferredValue(excluded.keys)
  const lockedKeys = useDeferredValue(locks.locks)
  // The attribute cap: hard 510, or the soft cap the log's reincarnations and the AA ranks give (owner, 2026-11-25).
  const statCap = useReincarnationCap()
  const statCaps = useMemo(() => attributeCaps(statCap), [statCap])
  // What fills those caps before gear: race, classes, Innate Eminence and the trio's suggested buffs (owner, 2026-12-12).
  const outside = useOutsideStats(classes.classes, prefs.level, prefs.countBuffs)
  // The character's deity gates the rows like the class picks (`bisAdmits`); null until `/outputfile achievements` states it.
  const deity = useDeity()
  const { setup, ranked, aims, summary, owned, collected, admit, listed, worn, sheet, chosen, applied, totals, hasteRoom, obtainNote, reach } = useBisSheet(rows, prefs, { classes: classes.classes, deity, model, state: plus, statCaps, outside, excluded: excludedKeys, locked: lockedKeys })
  const stated = useStated(rows, model, classes.classes, { admit, listed, held: owned, deity, excluded: excludedKeys })
  const lane = (chip: TierChip, tier: TierSetup['board'][TierChip]): void => setPrefs({ ...prefs, board: { ...setup.board, [chip]: tier } })
  const cap = (chip: TierChip, value: number | undefined): void => {
    const caps: Partial<Record<TierChip, number>> = Object.fromEntries(Object.entries(prefs.caps).filter(([k]) => k !== chip))
    if (value !== undefined) caps[chip] = value
    setPrefs({ ...prefs, caps, board: setup.board })
  }

  if (!ready || refused) {
    return <Typography sx={{ color: 'text.secondary', p: 2 }} data-testid="bis-empty">{refused ? 'The item data could not be read, so nothing can be ranked.' : 'Reading the item database…'}</Typography>
  }
  return (
    <Box data-testid="bis-view" sx={{ display: 'flex', flexDirection: 'column', gap: 1, height: '100%', minHeight: 0, overflow: 'auto', pr: 0.5 }}>
      <OutputKindLine kind="inventory" quiet testId="bis-dump-line" />
      <Controls
        prefs={prefs}
        setPrefs={setPrefs}
        classes={classes}
        setup={setup}
        reach={reach}
        ambi={ambi}
        upgrade={<UpgradeSlider state={upgrade.state} onChange={upgrade.set} testId="bis" compact note={LIKE_FOR_LIKE} />}
      >
        <ExcludedChip rows={rows} excluded={excludedItems} onOpenLoot={onOpenLoot} />
        <LockedChip rows={rows} locked={locked} onOpenLoot={onOpenLoot} />
      </Controls>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 440px) minmax(0, 1fr)' }, alignItems: 'start' }}>
        <TierBoard
          setup={setup}
          model={model}
          level={prefs.level}
          stated={stated}
          onLane={lane}
          onCap={cap}
          onStep={(step) => setPrefs({ ...prefs, step })}
          onSplit={() => setPrefs(withSplit(prefs))}
          onClear={() => setPrefs(withCleared(prefs))}
          onLoad={(text) => {
            const next = withPasted(prefs, classes.classes, text)
            if (next !== undefined) setPrefs(next)
            return next !== undefined
          }}
        />
        <Stack spacing={1} sx={{ minWidth: 0 }}>
          {summary !== null && (
            <AimSummary text={summary} empty={Object.keys(aims?.targets ?? {}).length === 0}>
              <AimPresets prefs={prefs} setPrefs={setPrefs} statCap={statCap.value} />
            </AimSummary>
          )}
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="bis-summary">
              {summaryText(sheet, setup)}
            </Typography>
            {applied !== null && (
              <Button size="small" variant="outlined" title="Put every item back in the slot the sheet chose for it" data-testid="bis-arrange-reset" onClick={() => setPrefs({ ...prefs, arrangement: null })}>
                Reset arrangement
              </Button>
            )}
          </Stack>
          <BisCells
            onSwap={(a, b) => setPrefs({ ...prefs, arrangement: withSwap(applied, chosen, sheet, [a, b]) })}
            sheet={sheet} worn={worn.cells} model={model} setup={ranked} classes={classes.classes} owned={owned} collected={collected} wishes={wishes} excluded={excluded} locks={locks} plus={plus.full} amplified={isAmplified(plus)} hasteRoom={hasteRoom} level={prefs.level} obtainNote={obtainNote} onOpenLoot={onOpenLoot} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {sheet.aim !== undefined && "A card's score is what its item adds towards your targets on top of the other slots: 100 is one stat of your top tier from nothing to its target. "}
            Hover a slot to compare its best item with what you wear and see where it drops; click it for the next five. Drag a card onto another, or use its swap button, to trade the two items between slots both fit (an Any slot takes anything). The lock keeps an item in its slot and the sheet fills the rest around it; a locked card does not swap. An amber card means the best item is not what you wear. A stat past your cap counts less, so a card's score is what the item adds to this loadout. Haste does not stack: a slot is credited only for haste above what your other slots give. Weapon ratios count only in Primary, Secondary and Range, never in an Any slot; Primary and a two-hander add the damage bonus, Secondary counts by your dual wield chance (eqlwiki's Dual Wield model). A Lore item is placed once; any other item may fill both rings, both ears, both wrists.
          </Typography>
        </Stack>
      </Box>
      <BisTargets rows={totals} plus={plus.full} prefs={prefs} setPrefs={setPrefs} setup={setup} statCap={statCap} aiming={aims !== null} />
    </Box>
  )
}

/** The view check lives here, as the Skills tab's does, so App.tsx pays one line for it. */
export function BisTab({ view, viewKey, onOpenLoot }: { view: View; viewKey: string; onOpenLoot?: (item: string) => void }): JSX.Element | null {
  return view === 'bis' ? <BisView key={viewKey} onOpenLoot={onOpenLoot} /> : null
}
