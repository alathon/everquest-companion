// gear/useBisSheet.ts — THE BEST IN SLOT SHEET AS A HOOK: what the sheet is worked out from, and the sheet itself.
//
// Moved out of BisView.tsx (2026-12-14, branch `zone-page-1215`) when the Maps tab's Zone page came to need the same
// sheet: its "Loot here" list and mob cards say which drop beats what the character wears, and that is the Best in
// slot tab's own worn compare (`cellScore` against the sheet's cell, the same call BisCompare.tsx makes). One copy of
// the inputs and one of the sheet, two readers; the tab's layout and its choices stay in BisView.tsx.

import { useDeferredValue, useMemo } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { ITEM_UPGRADE_BASE, type ItemUpgradeState } from '@shared/itemUpgrade'
import { bisHidden } from '@shared/planner/bisHidden'
import { alignPairsToWorn, defaultChipCaps, itemHasteCap, planBisSheet, readBisSheet, wornBySheet, type BisOptions, type BisPlan, type BisSheet } from '@shared/planner/bisSheet'
import { arrangementApplies, placementOf, type BisArrangement } from '@shared/planner/bisArrange'
import type { GearRow } from '@shared/planner/gear'
import type { BisLocks } from '@shared/planner/bisLocks'
import type { OutsideStats } from '@shared/planner/statOutside'
import { attributeCaps, itemHasteRoom, type StatCaps } from '@shared/planner/statCaps'
import type { TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { useEraView } from '../../lib/useEraFilter'
import { useReincarnationCap } from '../aa/useAaRanks'
import { useDeity } from '../character/useDeity'
import type { WornCell } from './BisCells'
import { aimRows, aimSummary } from './bisAimText'
import { activeSetup, type BisPrefs } from './bisPrefs'
import { loadoutTotals, ownedCopies, totalsRows } from './bisText'
import { collectionOnlyKeys } from './gearOwnership'
import { useEraHidden, useLeftOut, useGearClasses, useGearCompare, useGearIndex, useGearOwnership, useUpgradeState } from './gearData'
import { wornCell } from './gearCompare'
import { scaleAll } from './gearFilter'
import { useAims, useMostPossible } from './useBisAims'
import { useAmbidexterity, useLoggedSkills, useObtainableGate, useTierModel } from './useBisData'
import { useOutsideStats } from './useOutsideStats'

/** What is worn in each cell (the dump's join), with the item data's row when it knows the item. */
function useWorn(compare: ReturnType<typeof useGearCompare>, state: ItemUpgradeState): { cells: Map<PlanSlotId, WornCell>; rows: GearRow[] } {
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

/**
 * EVERYTHING THE SHEET IS WORKED OUT FROM BUT THE TAB'S OWN CHOICES: the item rows, the classes (the area's shared pick),
 * the upgrade slider, the tier model with Ambidexterity and the logged skills, the attribute cap, what fills the caps
 * before gear, and the deity. The Best in slot tab and the Zone page read the sheet from the same inputs.
 */
export function useBisInputs(prefs: BisPrefs) {
  const { rows, ready, refused } = useGearIndex()
  const classes = useGearClasses()
  const upgrade = useUpgradeState()
  const plus = useDeferredValue(upgrade.state)
  // Ambidexterity raises the off hand's weight (the wiki's dual wield model): the AA ranks, else the box.
  const ambi = useAmbidexterity(prefs.ambidexterity)
  // The character's logged skills (largest stated) beat the cap tables for Dual Wield, Double and Triple Attack.
  const skills = useLoggedSkills()
  const model = useTierModel(rows, classes.classes, prefs.level, { ambidexterity: ambi.on, skills })
  // The attribute cap: hard 510, or the soft cap the log's reincarnations and the AA ranks give (owner, 2026-11-25).
  const statCap = useReincarnationCap()
  const statCaps = useMemo(() => attributeCaps(statCap), [statCap])
  // What fills those caps before gear: race, classes, Innate Eminence and the trio's suggested buffs (owner, 2026-12-12).
  const outside = useOutsideStats(classes.classes, prefs.level, prefs.countBuffs)
  // The character's deity gates the rows like the class picks (`bisAdmits`); null until `/outputfile achievements` states it.
  // `knownDeity` is what the log states, for the Deity switch; `deity` is what gates, null while the switch is off.
  const knownDeity = useDeity()
  const deity = prefs.deityOn ? knownDeity : null
  return { rows, ready, refused, classes, upgrade, plus, ambi, model, statCap, statCaps, outside, deity, knownDeity }
}

/**
 * THE SHEET AT THE SLIDER'S PLUS-STATE (owner, 2026-11-24: *"it's hard to compare when i have a +7 or
 * +10 and it's showing a +0 ... a slider like on the other gear pages ... calculates them at the
 * specific level i want ... apples to apples"*). Every candidate AND every worn item is scaled to the
 * same state (`scaleAll`, the Gear table's own scaling), so the cards, the hover and the totals compare
 * like with like. The model (units) stays measured at base, so the slider moves scores, not what S means.
 */
export function useBisSheet(rows: readonly GearRow[], prefs: BisPrefs, { classes, deity, model, state, statCaps, outside, excluded, locked }: { classes: readonly ClassAbbr[]; deity: string | null; excluded: ReadonlySet<string>; locked: BisLocks; model: TierModel; state: ItemUpgradeState; statCaps: StatCaps; outside: OutsideStats }) {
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
    () => ({ rows: scaled, setup: ranked, model, classes, deity, admit, listed, owned: prefs.owned ? owned : undefined, held: owned, excluded, locked, hasteRoom, statCaps, outside: outside.total, keepReplaced: !prefs.replaced }),
    [scaled, ranked, model, classes, deity, admit, listed, owned, prefs.owned, excluded, locked, hasteRoom, statCaps, outside, prefs.replaced]
  )
  // NOTHING IS HIDDEN WITHOUT A WAY BACK (owner, 2026-12-15): what the replaced and deity rules each keep off the sheet.
  const hidden = useMemo(() => bisHidden(rows, base), [rows, base])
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
  return { setup, ranked, aims, summary, owned, collected, admit, listed, worn, sheet, chosen, applied, totals, hasteRoom, obtainNote: obtain.note, reach: obtain.reach, scaled, options: base, hasDump: compare.hasDump, hidden }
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
