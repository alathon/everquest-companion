// planner/bisSheet.ts — THE BEST IN SLOT SHEET: one item per cell of the character sheet, chosen by the
// player's own tier board (plans/2026-11-24-bis-sheet.md "The sheet" and "Version 2 design";
// requirements/bis-sheet.md).
//
// The asks it answers (Malkil, 2026-11-24): *"select classes, which limits what gear can be
// recommended to only items that are usable"*; *"The BiS recommendations should be based upon the
// weights given to these stats"*; *"respect Lore Equipped when determining if multiple of a single
// item can be equipped"*; *"weapon ratios should never be considered for either of the two ANY
// slots"*. The scoring is `tierWeights.ts`; the choice is `bisLoadout.ts` (the exact search `bisSearch.ts`,
// caps `bisCaps.ts`), or `bisAims.ts` when the player aims for numbers of their own (`BisOptions.aims`);
// this file builds the candidates per cell and reads the answer back, the same way for both.
//
// THE CELLS ARE THE BOARD'S 23 (`PLAN_SLOTS`): the paired slots twice, AMMO, and the two ANY cells,
// which host an item of any slot and read it as a stat stick (no ratio). A two-hander may sit only
// in PRIMARY (or an ANY cell, as a stat stick); three corpus rows also list SECONDARY and are kept
// out of it.
//
// LORE: any flag that starts with "Lore" limits an item to one cell. Measured 2026-11-24 over the
// 6,975 gear rows: "Lore Item" 2,628, "Lore Equipped" 520, "Lore" 4, "LORE EQUPPED" 1 (the wiki's
// spelling), "Lore Group: ..." 2. A Lore Group's members exclude EACH OTHER in the game; that is not
// modelled (two pages), each is only limited to itself.
//
// PURE, relative value imports (the shared/planner house rule) so the node test runner loads it.

import type { ClassAbbr } from '../classCombo'
import { isObtainable, isTemporary, type GearRow } from './gear'
import { arrowRank, isArrow, isBow } from './bisArrows'
import { aimReadings, aimTerms, aimsInForce, type AimReading, type AimRest, type AimTargets } from './aimStats'
import { aimLoadout, mostOfEach, type AimAnswer, type AimProblem } from './bisAims'
import { countedBeside, othersHaste, restOfEach, wornPart, wornRepeatCells, type CapRules, type FoldedCap, type LoadoutRest } from './bisCaps'
import { chooseLoadout, searchOrder, type Scored } from './bisLoadout'
import { itemLikeness } from './itemLikeness'
import type { BisLocks } from './bisLocks'
import type { SkillMod } from './skillMod'
import { gearHandedness, isPureCaster } from './roleWeights'
import { roomFor, type AttributeSum } from './statOutside'
import { HARD_STAT_CAPS, WORN_CAPS, isAttribute, type Attribute, type StatCap, type StatCaps } from './statCaps'
import { unusableReasons } from './usability'
import { CHIP_KEYS, RATIO_CHIPS, activeChips, isRatioChip, tierWeight, type AimStat, type TierChip, type TierSetup } from './tierChips'
import { cellRatio, chipUnit, round3, tierTerms, type Conversions, type TierModel, type TierTerm } from './tierWeights'
import { PLAN_SLOTS, equipSlotOf, isAnyCell, type PlanSlotId } from './types'
import { statsWithWorn, withoutWorn } from './wornEffect'

export interface BisOptions {
  rows: readonly GearRow[]
  setup: TierSetup
  model: TierModel
  /** the picked classes; empty = not stated, which admits every row (law 1) */
  classes: readonly ClassAbbr[]
  /** the character's FOLDED deity key (`useDeity`); null or absent = unknown, which admits every row (law 1) */
  deity?: string | null
  /** the caller's other gates (Current era): absent admits every row */
  admit?: (row: GearRow) => boolean
  /**
   * the tab's Era menu: false for a row of a release the player unticked there. Asked of every row, held,
   * looted and worn copies too (owner, 2026-12-14: "why is this showing kunark items when i don't have it
   * selected?"); what is worn still shows on the worn side. Absent while every box is ticked
   */
  listed?: (row: GearRow) => boolean
  /** owned-only mode: item key -> copies owned (bags, bank, worn). Absent = best overall */
  owned?: ReadonlyMap<string, number>
  /**
   * what the character holds (bags, bank, worn), read in BOTH modes for one thing only: a row no
   * player can obtain stays a candidate when the character holds it, capped to the copies held
   * (owner, 2026-11-25: *"If the character ACTUALLY OWNS an item, sure it should be considered"*)
   */
  held?: ReadonlyMap<string, number>
  /** item keys the player took off the sheet: never placed, in either mode, held or not */
  excluded?: ReadonlySet<string>
  /** item haste that can still count: the level's haste cap less the spell haste (`itemHasteRoom`); absent = no limit */
  hasteRoom?: number
  /** the WHOLE character's attribute caps; absent = eqlwiki's hard cap, 510 (`HARD_STAT_CAPS`). A cap the player sets on a chip wins */
  statCaps?: StatCaps
  /** attribute points that are not gear (race, AAs, buffs: `statOutside.ts`): they fill the caps first. Absent = none */
  outside?: AttributeSum
  /**
   * "Hit my targets" (owner, 2026-12-12): the numbers the player wants, and what stands beside the gear
   * (`aimStats.aimBeside`). The loadout is then the one closest to them, and a card's score what its item
   * adds towards them. Absent, or no target on a stat the board ranks: best by tier.
   */
  aims?: { targets: AimTargets; beside?: AimTargets }
  /**
   * The items the player locked in cells (owner, 2026-12-14: *"i want this item always in this slot"*; `bisLocks.ts`):
   * each is placed in its cell whatever the gates above say (a lock beats exclude) and every other cell is chosen around
   * it. Never Ammo. A lock the item cannot meet (no such row, it does not fit the cell) is passed over.
   */
  locked?: BisLocks
}

export interface BisPick {
  row: GearRow
  /**
   * the item's points in this cell, with haste counted only ABOVE the best haste the rest of the
   * loadout already gives (owner, 2026-11-24: *"you cant' stack HASTE items ... you just get the
   * highest haste amongst all the items with haste"*)
   */
  score: number
  /** the haste percent that counted in `score`: 0 when another cell already gives as much; negative = a penalty */
  hasteCounted: number
  /** the weapon ratio it was ranked by first (`damageFirst`), when an S ratio counts in this cell */
  damageFirst?: number
  /** the skill mods `score` counts, as an estimate (the Skill mods chip, `bisSkillMods.ts`); absent when none count */
  skillMods?: readonly SkillMod[]
  /** its worn effect counts nothing here: another pick gives the same effect (`wornEffect.ts` rule 3) */
  wornElsewhere?: true
}

export interface BisCell {
  cell: PlanSlotId
  pick?: BisPick & { reasons: TierTerm[] }
  /** the next best in this cell, picked or not elsewhere, scored against the same other-haste */
  runnersUp: BisPick[]
  /** the best haste percent the picks in the OTHER cells give (0 when none) */
  otherHaste: number
  /** what the picks in the OTHER cells give towards the caps, for scoring any item in this cell (`cellScore`) */
  rest?: LoadoutRest
  /** what they give towards the player's targets, when the sheet aims for them: a score here is then what the item adds */
  aim?: AimRest
  /** SECONDARY left empty because a two-hander sits in PRIMARY */
  closedByTwoHander?: true
  /** the haste percent its item is kept for: the one item holding the loadout's haste, and it would lose the slot without it (`hasteFloor`) */
  keptForHaste?: number
  /** AMMO holds the best arrow because RANGE holds a bow; runners-up are the next arrows */
  arrowForBow?: true
  /** the pick is the item the player locked here (`BisOptions.locked`) */
  locked?: true
}

export interface BisSheet {
  cells: BisCell[]
  /** the loadout's points, haste counted once, caps applied */
  total: number
  /** the loadout's value per chip (HASTE is the best single haste; ratios left out) */
  totals: Partial<Record<TierChip, number>>
  /** how many cells have an item */
  filled: number
  /** how the loadout does on each target it aimed for, best lane first; absent on a sheet by tier */
  aim?: AimReading[]
  /**
   * the player's own arrangement is in force (`readBisSheet`'s `placed`): `delta` is what it changed in `total`,
   * 0 unless a weapon moved between a hand (or Range) and an Any slot, where its ratio counts differently
   */
  arranged?: { delta: number }
}

/** The items the sheet wears. */
export const wornBySheet = (sheet: Pick<BisSheet, 'cells'>): GearRow[] => sheet.cells.flatMap((c) => (c.cell === 'AMMO' ? [] : (c.pick?.row ?? [])))

const RUNNERS_UP = 5
const REASONS = 3

/** Every flag spelling that starts with "Lore" (the census above). */
export function isLoreRow(row: Pick<GearRow, 'flags'>): boolean {
  return row.flags.some((f) => /^\s*lore\b/i.test(f))
}

/** Class and deity, by the Character and Exaltations screens' one rule (`usability.ts`); an unknown deity passes. */
export function usableBy(row: Pick<GearRow, 'classes' | 'deities'>, classes: readonly ClassAbbr[], deity: string | null = null): boolean {
  return unusableReasons({ classes: row.classes, deities: row.deities }, { classes, deity, level: null }).length === 0
}

/** Does this row go in this cell at all? (An Any cell takes anything; a two-hander never goes in Secondary.) */
export function fitsCell(row: Pick<GearRow, 'slots' | 'skill'>, cell: PlanSlotId): boolean {
  if (isAnyCell(cell)) return true
  const slot = equipSlotOf(cell)
  if (slot === null || !row.slots.includes(slot)) return false
  return !(slot === 'SECONDARY' && gearHandedness(row.skill) === '2h')
}

function copiesOf(row: GearRow, owned: ReadonlyMap<string, number> | undefined): number {
  const cap = isLoreRow(row) ? 1 : Number.POSITIVE_INFINITY
  return owned === undefined ? cap : Math.min(cap, owned.get(row.key) ?? 0)
}

function hastePerPercent(opts: Pick<BisOptions, 'setup' | 'model'>): number {
  if (!activeChips(opts.setup.split).includes('HASTE')) return 0
  return tierWeight(opts.setup.board.HASTE, opts.setup.step) / opts.model.units.HASTE
}

/**
 * The haste percent an item adds when `other` is already worn: worn haste does not stack, only the
 * highest counts, so it is the part above `other` (each side under the HASTE cap). A penalty
 * (negative haste) always counts in full.
 */
export function hasteCounted(haste: number, other: number, cap: number | undefined): number {
  if (haste <= 0) return haste
  const under = (h: number): number => (cap === undefined ? h : Math.min(h, cap))
  return Math.max(0, under(haste) - under(Math.max(0, other)))
}

/** The cap on item haste: the player's own HASTE cap or the room under the level's cap, the lower. */
export function itemHasteCap(opts: Pick<BisOptions, 'setup' | 'hasteRoom'>): number | undefined {
  const own = opts.setup.caps.HASTE
  if (opts.hasteRoom === undefined) return own
  return own === undefined ? opts.hasteRoom : Math.min(own, opts.hasteRoom)
}

/** Positive haste down to the cap; a penalty untouched. */
function underCap(haste: number, cap: number | undefined): number {
  return haste > 0 && cap !== undefined ? Math.min(haste, cap) : haste
}

/** An item's score in one cell beside a loadout whose other cells give `otherHaste`. */
export interface CellScore {
  score: number
  hasteCounted: number
  /** the terms, HASTE as counted, best first */
  terms: TierTerm[]
}

/** What the other cells give, as a score in one cell reads it. A `BisCell` is one. */
export type CellBeside = Pick<BisCell, 'otherHaste' | 'rest' | 'aim'>

/** A term as it counts beside the rest of the loadout: past a cap, at the cap's `over` rate. */
function besideRest(term: TierTerm, row: GearRow, rest: LoadoutRest | undefined): TierTerm {
  if (rest === undefined || term.value === 0) return term
  const counted = countedBeside(term, statsWithWorn(row), rest)
  return Math.abs(counted - term.value) < 1e-6 ? term : { ...term, counted, points: (term.points * counted) / term.value }
}

/** The same when the sheet aims for the player's targets: what the item adds towards them. */
function aimScore(row: GearRow, aim: AimRest, otherHaste: number, opts: Pick<BisOptions, 'setup' | 'model' | 'hasteRoom'>): CellScore {
  const cap = itemHasteCap(opts)
  const terms = aimTerms(row, aim, opts.model, cap)
  return { score: round3(terms.reduce((sum, t) => sum + t.points, 0)), hasteCounted: hasteCounted(statsWithWorn(row).HASTE ?? 0, otherHaste, cap), terms }
}

/** What each card, each runner-up and the worn compare read, so the three can never disagree. `beside`: the cell itself. */
export function cellScore(row: GearRow, cell: PlanSlotId, beside: CellBeside, opts: Pick<BisOptions, 'setup' | 'model' | 'classes' | 'hasteRoom'>): CellScore {
  const { otherHaste, rest } = beside
  if (cell === 'AMMO') return { score: 0, hasteCounted: 0, terms: [] } // no worn stats count in Ammo (owner, 2026-12-13)
  if (beside.aim !== undefined) return aimScore(row, beside.aim, otherHaste, opts)
  const terms = tierTerms(row, { model: opts.model, setup: opts.setup, slot: cell, classes: opts.classes, skipHaste: true }).map((t) => besideRest(t, row, rest))
  const counted = hasteCounted(statsWithWorn(row).HASTE ?? 0, otherHaste, itemHasteCap(opts))
  const rate = hastePerPercent(opts)
  if (counted !== 0 && rate !== 0) terms.push({ chip: 'HASTE', value: counted, points: counted * rate })
  terms.sort((a, b) => b.points - a.points)
  return { score: round3(terms.reduce((sum, t) => sum + t.points, 0)), hasteCounted: counted, terms }
}

/**
 * DAMAGE FIRST (owner, 2026-11-24: *"on weapons, the DAMAGE (ratio) should win out over stats and be
 * higher rated"*; *"if the ratio they chose is in the S slot, treat it as priortized ABOVE other stats
 * basically"*). His Wu's Fist of Mastery (ratio 0.73, no stats) lost Primary to Blood's Unity (0.55,
 * +15 to every stat), because a ratio counts in one cell while stats add up.
 *
 * So in a cell where an S-lane ratio chip counts (the hands, RANGE for a bow; never ANY), the weapon's
 * ratio, to two places, is ranked ABOVE everything else: the search sees it times `DAMAGE_FIRST`, a
 * weight no item's stats can reach, and stats only break a tie. The weight is taken back out of the
 * total and never shown: the cards show the ordinary score and say "damage first".
 */
export const DAMAGE_FIRST = 1_000_000

/**
 * The ratio an item is ranked by first in this cell (two places), or 0 when no S ratio chip counts there.
 * It is the ratio AS IT COUNTS IN THE CELL (`tierWeights.cellRatio`, the wiki's model, 2026-12-12): the
 * main hand's and a two-hander's with their damage bonus, an off-hand one-hander's plain ratio times the
 * off hand's weight. So the search's two-hander variant weighs the 2H's ratio against the main hand's
 * plus the weighted off hand's, and the assignment tries both one-handers in either hand (`bisSearch.ts`).
 */
export function damageFirst(row: GearRow, cell: PlanSlotId, opts: Pick<BisOptions, 'setup' | 'model' | 'classes'>): number {
  let best = 0
  for (const chip of RATIO_CHIPS) {
    if (opts.setup.board[chip] !== 'S') continue
    const v = cellRatio(row, chip, { model: opts.model, slot: cell, classes: opts.classes })?.value
    if (v !== undefined && v > best) best = v
  }
  return Math.round(best * 100) / 100
}

/** Every admitted row in one cell, scored and sorted best-first: damage first where it applies, then the score. */
function scoreCell(cell: PlanSlotId, rows: readonly GearRow[], opts: BisOptions): Scored[] {
  const rate = hastePerPercent(opts)
  const ctx = { model: opts.model, setup: opts.setup, slot: cell, classes: opts.classes, skipHaste: true }
  const cap = itemHasteCap(opts)
  const out: Scored[] = []
  for (const row of rows) {
    if (!fitsCell(row, cell)) continue
    // Ammo gives no stats (owner, 2026-12-13), so only an arrow, for the bow in Range, is worth listing there.
    if (cell === 'AMMO' && !isArrow(row)) continue
    const terms = tierTerms(row, ctx)
    const stats = round3(terms.reduce((sum, t) => sum + t.points, 0))
    const haste = cell === 'AMMO' ? 0 : underCap(statsWithWorn(row).HASTE ?? 0, cap)
    const prio = damageFirst(row, cell, opts)
    out.push({ key: row.key, row, terms, base: stats + prio * DAMAGE_FIRST, prio, haste, copies: copiesOf(row, opts.owned ?? (isObtainable(row) ? undefined : opts.held)), twoHand: gearHandedness(row.skill) === '2h', bow: isBow(row), attrs: cell === 'AMMO' ? {} : statsWithWorn(row), display: round3(stats + Math.max(0, haste) * rate), ...(cell === 'AMMO' ? {} : wornPart(row, ctx)) })
  }
  return out.sort((a, b) => b.prio - a.prio || b.display - a.display || a.row.name.localeCompare(b.row.name))
}

/** AMMO's arrows best-first: DMG with elemental damage at its weight (`bisArrows.ts`), then the score, then the name. */
function arrowList(list: readonly Scored[]): Scored[] {
  return list.filter((s) => isArrow(s.row)).sort((a, b) => arrowRank(b.row) - arrowRank(a.row) || b.display - a.display || a.row.name.localeCompare(b.row.name))
}

/** Out whatever the character holds: the player excluded it, its release is unticked here, it is gone at the next camp, or no player wears it. */
function neverPlaced(row: GearRow, gate: Pick<BisOptions, 'excluded' | 'listed'>): boolean {
  return gate.excluded?.has(row.key) === true || isTemporary(row) || row.noClass === true || gate.listed?.(row) === false
}

/**
 * THE ROW GATE: may the sheet use this row at all? Dropped before any scoring (owner, 2026-11-25: *"we
 * simply need to just ignore items that are impossible to get before we even start our
 * calculation"*):
 *   - an item the player excluded (`BisOptions.excluded`; Malkil, 2026-12-12), always, held or worn too;
 *   - an item of a release the tab's Era menu leaves out (`BisOptions.listed`; owner, 2026-12-14), held,
 *     looted or worn too: the menu says which releases the sheet draws from, not whether the item can be had;
 *   - a `Temporary` or `Summoned:` item, always, held or not: it is gone at the next camp (`isTemporary`);
 *   - a `Class: NONE` item, always (`GearRow.noClass`): no player wears it (a pet-illusion form);
 *   - owned-only mode: a row the character does not hold;
 *   - a class the picks do not include, or a deity the character does not follow (`usableBy`);
 *   - a row no player can obtain (`GearRow.unobtainable`), and a row the caller's gates refuse
 *     (Current era, which here admits only a POSITIVE in-era, the Recommended tab's rule), unless
 *     the character holds a copy: holding it proves it can be had (owner, 2026-11-25: *"If the
 *     character ACTUALLY OWNS an item, sure it should be considered"*; BRANCH_NOTES: an owned item is owned).
 * Exported so the tab's other walk over the rows (`BisView.useStated`) asks the same question.
 */
export function bisAdmits(row: GearRow, gate: Pick<BisOptions, 'classes' | 'deity' | 'admit' | 'owned' | 'held' | 'excluded' | 'listed'>): boolean {
  if (neverPlaced(row, gate)) return false
  if (gate.owned !== undefined && (gate.owned.get(row.key) ?? 0) <= 0) return false
  if (!usableBy(row, gate.classes, gate.deity)) return false
  const holds = ((gate.owned ?? gate.held)?.get(row.key) ?? 0) > 0
  return holds || (isObtainable(row) && (gate.admit === undefined || gate.admit(row)))
}

/** The rows the sheet may use at all, dropped before any scoring. */
function admitted(opts: BisOptions): GearRow[] {
  return opts.rows.filter((row) => bisAdmits(row, opts))
}

/** Points one value unit of a chip is worth on the board (lane weight / unit). */
function chipRate(opts: Pick<BisOptions, 'setup' | 'model'>, chip: TierChip): number {
  return tierWeight(opts.setup.board[chip], opts.setup.step) / chipUnit(opts.model.units, chip)
}

/** The default caps as plain numbers, for the totals table: the attribute chips' (STA, INT and WIS count inside HP and Mana) and the worn ones. */
export function defaultChipCaps(statCaps: StatCaps = HARD_STAT_CAPS): Partial<Record<TierChip, number>> {
  const out: Partial<Record<TierChip, number>> = {}
  for (const chip of CHIP_KEYS) if (isAttribute(chip) && statCaps[chip] !== undefined) out[chip] = statCaps[chip].value
  for (const [chip, cap] of Object.entries(WORN_CAPS)) out[chip as TierChip] = cap.value
  return out
}

/** The attributes that count inside a chip, and the conversion that turns a point into it. */
const FOLDED: readonly { attr: Attribute; chip: TierChip; per: keyof Conversions }[] = [
  { attr: 'STA', chip: 'HP', per: 'hpPerSta' },
  { attr: 'WIS', chip: 'MANA', per: 'manaPerWis' },
  { attr: 'INT', chip: 'MANA', per: 'manaPerInt' }
]

/** STA's cap inside HP, INT's and WIS's inside Mana, for the classes that convert them; their chips get a rate. */
function foldedCaps(opts: BisOptions, statCaps: StatCaps, perValue: Map<TierChip, number>): FoldedCap[] {
  const out: FoldedCap[] = []
  for (const f of FOLDED) {
    const cap = statCaps[f.attr]
    const perPoint = opts.model.conv[f.per]
    if (cap === undefined || perPoint === 0 || opts.setup.board[f.chip] === 'Off') continue
    perValue.set(f.chip, chipRate(opts, f.chip))
    out.push({ attr: f.attr, chip: f.chip, cap, perPoint })
  }
  return out
}

/** A cap on the gear alone: the player's own number or the game's worn cap, the lower. */
function wornCap(chip: TierChip, own: number | undefined): StatCap | undefined {
  const game = chip === 'END_REGEN' ? WORN_CAPS.END_REGEN : undefined
  return own === undefined || (game !== undefined && game.value <= own) ? game : { value: own, over: 0 }
}

/**
 * The gear room under one attribute's cap. A number the player set is the WHOLE character's total too,
 * and hard, unless it is the cap in force itself (the "Attributes to the cap" button), which keeps the
 * soft cap's fifth.
 */
function attributeRoom(chip: Attribute, own: number | undefined, whole: StatCaps, outside: AttributeSum | undefined): StatCap | undefined {
  const inForce = whole[chip]
  const cap = own === undefined || own === inForce?.value ? inForce : { value: own, over: 0 }
  return cap === undefined || outside === undefined ? cap : roomFor({ [chip]: cap }, outside)[chip]
}

/**
 * The caps on the board: the player's own on any chip (hard), else the attribute default
 * (eqlwiki's hard cap, or the caller's `statCaps`). The damage-first weight rides along so the caps
 * pass ranks weapons the way the search does.
 */
function capRules(opts: BisOptions): CapRules | undefined {
  const { setup } = opts
  const whole = opts.statCaps ?? HARD_STAT_CAPS
  const statCaps = opts.outside === undefined ? whole : roomFor(whole, opts.outside)
  const caps = new Map<TierChip, StatCap>()
  const perValue = new Map<TierChip, number>()
  for (const chip of activeChips(setup.split)) {
    const own = setup.caps[chip]
    const cap = isAttribute(chip) ? attributeRoom(chip, own, whole, opts.outside) : wornCap(chip, own)
    // The Skill mods chip is an estimate with no total of its own: never capped (`bisSkillMods.ts`).
    if (cap === undefined || isRatioChip(chip) || chip === 'SKILL_MOD' || setup.board[chip] === 'Off') continue
    if (chip !== 'HASTE') caps.set(chip, cap)
    perValue.set(chip, chipRate(opts, chip))
  }
  const folded = foldedCaps(opts, statCaps, perValue)
  if (perValue.size === 0) return undefined
  return { caps, perValue, folded, prioWeight: DAMAGE_FIRST, hastePerPercent: hastePerPercent(opts), hasteCap: itemHasteCap(opts) }
}

/** How far down a cell's list the runners-up are re-scored against the loadout's haste before the top five are kept. */
const RUNNER_POOL = 40

interface CellReading {
  otherHaste: number
  opts: BisOptions
  ordered?: boolean
  taken?: ReadonlySet<string>
  rest?: LoadoutRest
  aim?: AimRest
  /** the cell's list at the past-the-cap prices, when a cap binds; the best for the targets, when the sheet aims */
  surplus?: readonly Scored[]
  /** the pick's worn effect is another pick's too: scored without it */ wornRepeat?: boolean
}

/** The skill mods a score counts (its Skill mods term), for the card's estimate note. */
function modsOf(terms: readonly TierTerm[]): Pick<BisPick, 'skillMods'> {
  const mods = terms.find((t) => t.chip === 'SKILL_MOD' && t.points !== 0)?.mods
  return mods === undefined ? {} : { skillMods: mods }
}

/** One cell read back; `ordered` keeps the list's own order for the runners-up (the arrows, by damage). */
function readCell(cell: PlanSlotId, list: readonly Scored[], index: number, { otherHaste, opts, ordered, taken, rest, aim, surplus, wornRepeat }: CellReading): BisCell {
  const picked = index >= 0 ? list[index] : undefined
  const free = (from: readonly Scored[]): Scored[] => from.filter((s) => s !== picked && !(taken?.has(s.key) ?? false)).slice(0, RUNNER_POOL)
  // Past a cap, the best by full price are not the best here: the best at the past-the-cap prices compete too.
  const scored = [...new Set([...free(list), ...(surplus === undefined || ordered === true ? [] : free(surplus))])]
    .map((s) => {
      const c = cellScore(s.row, cell, { otherHaste, rest, aim }, opts)
      return { row: s.row, score: c.score, hasteCounted: c.hasteCounted, ...(s.prio > 0 ? { damageFirst: s.prio } : {}), ...modsOf(c.terms) }
    })
  if (ordered !== true) scored.sort((a, b) => (b.damageFirst ?? 0) - (a.damageFirst ?? 0) || b.score - a.score || a.row.name.localeCompare(b.row.name))
  const runnersUp = scored.slice(0, RUNNERS_UP)
  const base = { cell, runnersUp, otherHaste, ...(rest === undefined ? {} : { rest }), ...(aim === undefined ? {} : { aim }) }
  if (picked === undefined) return base
  const c = cellScore(wornRepeat === true ? withoutWorn(picked.row) : picked.row, cell, base, opts)
  const reasons = c.terms.filter((t) => t.points > 0).slice(0, REASONS)
  const pick = { row: picked.row, score: c.score, hasteCounted: c.hasteCounted, reasons, ...(picked.prio > 0 ? { damageFirst: picked.prio } : {}), ...modsOf(c.terms), ...(wornRepeat === true ? { wornElsewhere: true as const } : {}) }
  return { ...base, pick }
}

/**
 * Per cell, the item keys a runner-up list must not offer: planned in its paired cell (`PAIRS`) and no second copy
 * to put here. Lore is always one; a plain item needs two held (`owned`, else `held`; none known = one).
 * Owner, 2026-12-11: *"no reason to recommend bashing on the other ear if it's already on."*
 */
function takenElsewhere(order: readonly PlanSlotId[], picks: readonly (Scored | undefined)[], opts: BisOptions): ReadonlySet<string>[] {
  const counts = opts.owned ?? opts.held
  return order.map((cell) => {
    const keys = new Set<string>()
    const sibling = PAIRS.find((pair) => pair.includes(cell))?.find((c) => c !== cell)
    const p = sibling === undefined ? undefined : picks[order.indexOf(sibling)]
    if (p !== undefined && (isLoreRow(p.row) || (counts?.get(p.key) ?? 0) < 2)) keys.add(p.key)
    return keys
  })
}

/** What one picked item gives, added into the loadout's totals (a worn effect another pick gives, nothing). */
function addTotals(totals: Partial<Record<TierChip, number>>, pick: BisPick, opts: BisOptions, cell?: PlanSlotId): void {
  if (cell === 'AMMO') return // an item in Ammo gives no stats (owner, 2026-12-13)
  const values = opts.model.valuesOf(pick.wornElsewhere === true ? withoutWorn(pick.row) : pick.row)
  for (const chip of activeChips(opts.setup.split)) {
    const v = values[chip]
    if (v === undefined || isRatioChip(chip)) continue
    totals[chip] = chip === 'HASTE' ? Math.max(totals.HASTE ?? v, v) : (totals[chip] ?? 0) + v
  }
}

/** The cells that come in twos: the same slot, so either holds the other's pick at the same score. */
const PAIRS: readonly (readonly [PlanSlotId, PlanSlotId])[] = [['EAR', 'EAR2'], ['WRIST', 'WRIST2'], ['FINGER', 'FINGER2'], ['ANY1', 'ANY2']]

/** The worn item itself outranks any likeness (`itemLikeness` ends at 5). */
const SAME_ITEM = 100

/**
 * LAY EACH PAIR ON THE SIDE THE PLAYER ALREADY WEARS IT (owner, 2026-11-24: *"i have earring of
 * bashing, just on the other ear....."*, *"if an item is lore i can't equip 2...."*). The search
 * puts a pair's two picks in either order, so an item worn in the second ear could be shown in the
 * first, read as a second copy, with an amber border on both. Swapping the two cells (pick, its
 * other-haste and runners-up together) changes no score and no total: only the side.
 *
 * WITH NEITHER PICK WORN, EACH FACES THE WORN ITEM IT IS MOST LIKE (`itemLikeness`; owner, 2026-12-12:
 * his Jagged Blade was compared with his shield and the sheet's shield with Blood's Unity).
 */
export function alignPairsToWorn(sheet: BisSheet, wornRow: (cell: PlanSlotId) => GearRow | undefined, model: TierModel): BisSheet {
  const cells = [...sheet.cells]
  const hit = (c: BisCell | undefined, side: PlanSlotId): number => {
    const [pick, worn] = [c?.pick?.row, wornRow(side)]
    if (pick === undefined || worn === undefined) return 0
    return pick.key === worn.key ? SAME_ITEM : itemLikeness(pick, worn, model)
  }
  for (const [a, b] of PAIRS) {
    const i = cells.findIndex((c) => c.cell === a)
    const j = cells.findIndex((c) => c.cell === b)
    // A locked pick stays in the cell it was locked in.
    if (i < 0 || j < 0 || cells[i].locked === true || cells[j].locked === true) continue
    if (hit(cells[j], a) + hit(cells[i], b) <= hit(cells[i], a) + hit(cells[j], b) + 1e-9) continue
    const first = cells[i]
    cells[i] = { ...cells[j], cell: a }
    cells[j] = { ...first, cell: b }
  }
  return { ...sheet, cells }
}

/** The scored lists every choice is made from, the arrows AMMO holds for a bow, and the haste one item must keep. */
export interface Candidates {
  order: PlanSlotId[]
  /** each cell's admitted rows best-first, a locked item added where the gates left it out: what the sheet reads back */
  lists: Scored[][]
  /** what the searches choose from: `lists`, but a locked cell offers only its item, weighted (`lockedLists`) */
  search: Scored[][]
  arrows: Scored[]
  hasteFloor: number
}

function candidatesOf(opts: BisOptions): Candidates {
  const rows = admitted(opts)
  const order = searchOrder()
  const lists = order.map((cell) => scoreCell(cell, rows, opts))
  const floor = hasteFloor(opts, lists)
  return { order, lists, search: lockedLists(order, lists, opts), arrows: arrowList(lists[order.indexOf('AMMO')]), hasteFloor: floor }
}

/**
 * WHAT A LOCK WEIGHS IN EVERY SEARCH, in damage-first ratio points (owner, 2026-12-14: *"i want this item always in this
 * slot"*): 100 x `DAMAGE_FIRST`, 1e8 points. A whole loadout is worth about 2e7 at most (three ratios of a few points at
 * `DAMAGE_FIRST`, and 23 cells of stats at "S always wins", 25^3 a unit), so no search ever leaves a locked item out to
 * gain elsewhere: the exact search (its `base`), the caps pass and the targets' search (their `prio x prioWeight`) all
 * count it. It rides on `prio` only in `Candidates.search`, so it is taken back out with the damage-first weight
 * (`choose`) and never shown.
 */
const LOCK_PRIO = 100

/**
 * The lists the searches choose from: a locked cell offers only its item, at `LOCK_PRIO` and at least one copy, so the
 * cell holds it or nothing, and every search holds it. A locked item the gates left out of its cell's list (excluded,
 * another release, a class the picks lack, not owned in Owned only) is scored into that list first, so the sheet reads it
 * back: the lock is the player's own word. `lists` itself when nothing is locked.
 */
function lockedLists(order: readonly PlanSlotId[], lists: Scored[][], opts: BisOptions): Scored[][] {
  const locked = opts.locked
  if (locked === undefined) return lists
  let any = false
  const out = order.map((cell, i) => {
    const key = locked[cell]
    if (key === undefined || cell === 'AMMO') return lists[i]
    const own = lists[i].find((s) => s.key === key) ?? lockedRow(cell, key, opts)
    if (own === undefined) return lists[i]
    if (!lists[i].includes(own)) lists[i].push(own)
    any = true
    return [{ ...own, prio: own.prio + LOCK_PRIO, base: own.base + LOCK_PRIO * DAMAGE_FIRST, copies: Math.max(1, own.copies) }]
  })
  return any ? out : lists
}

/** A locked row the gates left out, scored in its cell; undefined when no row has the key or it does not fit the cell. */
function lockedRow(cell: PlanSlotId, key: string, opts: BisOptions): Scored | undefined {
  const row = opts.rows.find((r) => r.key === key)
  return row === undefined ? undefined : scoreCell(cell, [row], opts).at(0)
}

/**
 * A choice made on `Candidates.search`, read onto `lists`: a locked cell's weighted entry becomes its item's own (so
 * every reading shows its real `prio`), the other cells' lists being the same arrays.
 */
function onLists(c: Candidates, chosen: Chosen): Chosen {
  if (c.search === c.lists) return chosen
  const own = (i: number, s: Scored): Scored => (c.search[i] === c.lists[i] ? s : (c.lists[i].find((x) => x.key === s.key) ?? s))
  const choice = chosen.choice.map((j, i) => (j < 0 || c.search[i] === c.lists[i] ? j : c.lists[i].indexOf(own(i, c.search[i][j]))))
  const surplus = chosen.surplus?.map((list, i) => (c.search[i] === c.lists[i] ? list : list.map((s) => own(i, s))))
  return { ...chosen, choice, ...(surplus === undefined ? {} : { surplus }) }
}

/** How much of the best haste that can count the one kept haste item must give. */
export const HASTE_KEPT = 0.75

/**
 * ALWAYS ONE GOOD HASTE ITEM (owner, 2026-12-12, after the sheet swapped his Belt of the Four Winds, 50% at +11,
 * for Skinner's Belt and left him none: *"yes always at least 1 haste item"*). While Haste is in a tier and some
 * item haste can still count, the loadout holds one item giving at least `HASTE_KEPT` of the best haste any
 * admitted item gives under the cap; of the loadouts that do, the best total wins, so the cheapest slot gives way.
 * Not for a sheet of pure casters only (*"unless someone is a pure caster only casting spells i suppose?"*;
 * `roleWeights.isPureCaster`: ENC, MAG, NEC, WIZ), nor with no class picked. 0 = no such rule.
 */
function hasteFloor(opts: BisOptions, lists: readonly Scored[][]): number {
  if (hastePerPercent(opts) <= 0 || !opts.classes.some((c) => !isPureCaster(c))) return 0
  // `Scored.haste` is already held to the item haste cap.
  const best = lists.reduce((top, list) => list.reduce((m, s) => Math.max(m, s.haste), top), 0)
  return best * HASTE_KEPT
}

/** The board's rules with the haste rule in them. */
const withFloor = (rules: CapRules, floor: number): CapRules => (floor > 0 ? { ...rules, hasteFloor: floor } : rules)

/** The targets as a problem for `bisAims.ts`; undefined when the sheet is by tier. */
function aimProblem(opts: BisOptions, c: Candidates, rules: CapRules | undefined): AimProblem | undefined {
  const { order, search: lists, arrows } = c
  const aims = opts.aims === undefined ? [] : aimsInForce(opts.setup, opts.aims.targets, opts.aims.beside)
  return aims.length === 0 ? undefined : { order, lists, arrow: arrows.at(0), aims, model: opts.model, rules: rules ?? withFloor(uncapped(opts), c.hasteFloor) }
}

/**
 * The most of each stat asked for that this sheet could hold if it aimed for nothing else, whole character
 * or gear as its target counts it: what to say beside a target no gear reaches.
 */
export function mostPossible(opts: BisOptions, stats: readonly AimStat[]): Partial<Record<AimStat, number>> {
  const aims = stats.map((stat) => ({ stat, target: 1, beside: opts.aims?.beside?.[stat] ?? 0, weight: 1 }))
  const c = candidatesOf(opts)
  const most = mostOfEach({ order: c.order, lists: c.search, arrow: c.arrows.at(0), aims, model: opts.model, rules: withFloor(capRules(opts) ?? uncapped(opts), c.hasteFloor) })
  return Object.fromEntries(stats.map((s, i) => [s, most[i]]))
}

/** The rules of a board with no capped stat on it: haste once, and the damage-first weight. */
function uncapped(opts: BisOptions): CapRules {
  return { caps: new Map(), perValue: new Map(), prioWeight: DAMAGE_FIRST, hastePerPercent: hastePerPercent(opts), hasteCap: itemHasteCap(opts) }
}

/** The chosen loadout, by tier or for the targets, with what reading it back needs. */
export interface Chosen {
  choice: number[]
  /** what the loadout is worth, the damage-first weight left out */
  worth: number
  surplus?: Scored[][]
  rules?: CapRules
  aimed?: AimAnswer & Pick<AimProblem, 'aims'>
}

function choose(opts: BisOptions, c: Candidates): Chosen {
  const board = capRules(opts)
  const rules = board === undefined ? undefined : withFloor(board, c.hasteFloor)
  // No cap on the board: the pass still runs when two picks give one worn effect (`bisCaps.capsBind`).
  const tier = chooseLoadout(c.order, c.search, c.arrows.at(0), { rules: rules ?? withFloor(uncapped(opts), c.hasteFloor), perPercent: hastePerPercent(opts), floor: c.hasteFloor })
  const problem = aimProblem(opts, c, rules)
  if (problem !== undefined) {
    const aimed = aimLoadout(problem, tier.choice)
    return onLists(c, { choice: aimed.choice, worth: aimed.total, surplus: aimed.ranked, aimed: { ...aimed, aims: problem.aims } })
  }
  // The damage-first weight ranks (a lock's weight with it); it is no part of what the loadout is worth.
  const ranked = c.search.reduce((sum, list, i) => sum + (tier.choice[i] >= 0 ? list[tier.choice[i]].prio : 0), 0)
  return onLists(c, { choice: tier.choice, worth: tier.total - ranked * DAMAGE_FIRST, surplus: tier.surplus, rules })
}

/** The one cell holding the kept haste, when another item there outscores it but for its haste: its card says so. */
function markKeptForHaste(byCell: Map<PlanSlotId, BisCell>, floor: number, opts: BisOptions): void {
  if (floor <= 0) return
  const cap = itemHasteCap(opts)
  const holders = [...byCell.values()].filter((c) => c.pick !== undefined && underCap(statsWithWorn(c.pick.row).HASTE ?? 0, cap) >= floor)
  const [cell] = holders
  if (holders.length !== 1 || cell.pick === undefined) return
  const fromHaste = cellScore(cell.pick.row, cell.cell, cell, opts).terms.reduce((sum, t) => sum + (t.chip === 'HASTE' ? t.points : 0), 0)
  const rival = cell.runnersUp.find((r) => (r.damageFirst ?? 0) === (cell.pick?.damageFirst ?? 0))
  if (rival !== undefined && rival.score > cell.pick.score - fromHaste + 1e-6) cell.keptForHaste = underCap(statsWithWorn(cell.pick.row).HASTE ?? 0, cap)
}

/** The index a cell reads its pick at: Ammo holds an arrow only for a bow (anything else there scores nothing); with a bow, into the arrows. */
function pickIndex(at: number, { ammoWithoutBow, arrows, list }: { ammoWithoutBow: boolean; arrows: Scored[] | undefined; list: Scored[] }): number {
  if (ammoWithoutBow) return -1
  return arrows !== undefined && at >= 0 ? arrows.indexOf(list[at]) : at
}

/** The loadout chosen and what it was chosen from: the expensive part, read back by `readBisSheet` as often as the player rearranges it. */
export interface BisPlan {
  opts: BisOptions
  candidates: Candidates
  chosen: Chosen
}

/** Scores every admitted row once per cell and chooses the loadout (`choose`). */
export function planBisSheet(opts: BisOptions): BisPlan {
  const candidates = candidatesOf(opts)
  return { opts, candidates, chosen: choose(opts, candidates) }
}

/**
 * THE SHEET. Scores every admitted row once per cell, chooses the loadout (`choose`), and reads
 * the answer in `PLAN_SLOTS` order. With a bow in RANGE, AMMO is read off the arrows, best damage first.
 */
export function buildBisSheet(opts: BisOptions): BisSheet {
  return readBisSheet(planBisSheet(opts))
}

/**
 * THE PLAYER'S OWN ARRANGEMENT (owner, 2026-12-13: *"items that are recommended for either Any slot can be swapped with
 * the recommendations for the other Any slot or for the slot(s) that the item would normally be equipped ... they
 * should be able to be rearranged between those slots in any combination"*): the item key each listed cell holds, or
 * null for one left empty. It may only move the chosen picks between the cells it lists (`rearrange`), never Ammo.
 */
export type BisPlacement = Partial<Record<PlanSlotId, string | null>>

/** A placement read onto the chosen loadout: the indices, where each cell's item came from, and what that did to the total. */
interface Rearranged {
  choice: number[]
  /** per cell, the cell whose chosen item it now holds (itself when nothing moved) */
  from: number[]
  delta: number
}

const EMPTY_CELL = ''

/** A cell's item as the loadout's total counts it: its stats there, the damage-first weight left out (`choose`). */
const worthIn = (list: readonly Scored[], index: number): number => (index < 0 ? 0 : list[index].base - list[index].prio * DAMAGE_FIRST)

/**
 * THE TWO-HANDER RULE UNDER A REARRANGEMENT: Primary keeps a two-hander, or keeps a one-hander. Bringing one in would
 * have to empty Secondary and taking one out would leave Secondary open with nothing chosen for it; both change the
 * loadout, not only where its items sit.
 */
function handsKept(order: readonly PlanSlotId[], lists: readonly Scored[][], before: readonly number[], after: readonly number[]): boolean {
  const p = order.indexOf('PRIMARY')
  const twoHand = (c: readonly number[]): boolean => c[p] >= 0 && lists[p][c[p]].twoHand
  return twoHand(before) === twoHand(after)
}

/** A bow the player moved into Range gets the arrow Ammo holds for a bow, when a copy is free (it scores nothing: `cellScore`). */
function arrowForMovedBow({ order, lists, arrows }: Candidates, out: number[]): void {
  const [range, ammo] = [order.indexOf('RANGE'), order.indexOf('AMMO')]
  const arrow = arrows.at(0)
  if (arrow === undefined || out[ammo] >= 0 || out[range] < 0 || lists[range][out[range]].bow !== true) return
  if (out.filter((j, i) => j >= 0 && lists[i][j].key === arrow.key).length < arrow.copies) out[ammo] = lists[ammo].indexOf(arrow)
}

/**
 * The chosen loadout with the player's placement, or undefined when the placement is not a rearrangement of it (an
 * item it does not hold there, one that does not fit its new cell, Ammo, the two-hander rule): the sheet then reads
 * as chosen. The total changes only where an item's points depend on its cell: a weapon's ratio counts in the hands and
 * Range, never in an Any slot (`tierWeights.ratioCounts`). Aiming for targets nothing depends on the cell.
 */
function rearrange(c: Candidates, chosen: Chosen, placed: BisPlacement): Rearranged | undefined {
  const { order, lists } = c
  const choice = chosen.choice
  const at = (Object.keys(placed) as PlanSlotId[]).map((cell) => order.indexOf(cell))
  if (at.some((i) => i < 0 || order[i] === 'AMMO')) return undefined
  const keyAt = (i: number): string => (choice[i] >= 0 ? lists[i][choice[i]].key : EMPTY_CELL)
  const free = [...at]
  const out = [...choice]
  const from = order.map((_, i) => i)
  for (const i of at) {
    const want = placed[order[i]] ?? EMPTY_CELL
    const k = free.findIndex((j) => keyAt(j) === want)
    out[i] = want === EMPTY_CELL ? -1 : lists[i].findIndex((s) => s.key === want)
    if (k < 0 || (want !== EMPTY_CELL && out[i] < 0)) return undefined
    from[i] = free.splice(k, 1)[0]
  }
  if (!handsKept(order, lists, choice, out)) return undefined
  arrowForMovedBow(c, out)
  const delta = chosen.aimed !== undefined ? 0 : at.reduce((sum, i) => sum + worthIn(lists[i], out[i]) - worthIn(lists[i], choice[i]), 0)
  return { choice: out, from, delta }
}

/**
 * The sheet read off a plan: as chosen, or with the player's `placed` arrangement (`BisPlacement`), every cell then
 * read again around the items it holds (the other cells' haste and caps, the runners-up, the kept haste item, Ammo's
 * arrow for a bow), so the cards, the hover and the totals follow it. `arranged` says it took.
 */
export function readBisSheet(plan: BisPlan, placed?: BisPlacement): BisSheet {
  const { opts, candidates, chosen } = plan
  const moved = placed === undefined ? undefined : rearrange(candidates, chosen, placed)
  const { byCell, totals } = readCells(plan, moved)
  if (totals.HASTE !== undefined) totals.HASTE = underCap(totals.HASTE, itemHasteCap(opts))
  markKeptForHaste(byCell, candidates.hasteFloor, opts)
  const secondary = byCell.get('SECONDARY')
  if (secondary !== undefined && gearHandedness(byCell.get('PRIMARY')?.pick?.row.skill) === '2h') secondary.closedByTwoHander = true
  const cellsOut = PLAN_SLOTS.map((cell) => byCell.get(cell) ?? { cell, runnersUp: [], otherHaste: 0 })
  const aim = chosen.aimed === undefined ? {} : { aim: aimReadings(chosen.aimed.aims, chosen.aimed.gear) }
  const arranged = moved === undefined ? {} : { arranged: { delta: round3(moved.delta) } }
  return { cells: cellsOut, total: round3(chosen.worth + (moved?.delta ?? 0)), totals, filled: cellsOut.filter((c) => c.pick !== undefined).length, ...aim, ...arranged }
}

/** Every cell read back around the items the loadout (or the player's rearrangement of it) puts in the others, and the totals they add up to. */
function readCells({ opts, candidates, chosen }: BisPlan, moved: Rearranged | undefined): { byCell: Map<PlanSlotId, BisCell>; totals: Partial<Record<TierChip, number>> } {
  const { order, lists, arrows } = candidates
  const [ammo, range] = [order.indexOf('AMMO'), order.indexOf('RANGE')]
  const choice = moved?.choice ?? chosen.choice
  const { surplus, rules, aimed } = chosen
  const bowUp = choice[range] >= 0 && lists[range][choice[range]].bow === true
  const byCell = new Map<PlanSlotId, BisCell>()
  const totals: Partial<Record<TierChip, number>> = {}
  const planned = order.map((_, i) => (choice[i] >= 0 ? lists[i][choice[i]] : undefined))
  const other = othersHaste(planned)
  const taken = takenElsewhere(order, planned, opts)
  const rests = rules === undefined ? undefined : restOfEach(planned, rules)
  order.forEach((cell, i) => {
    const onArrows = bowUp && i === ammo && arrows.length > 0
    const index = pickIndex(choice[i], { ammoWithoutBow: i === ammo && !bowUp, arrows: onArrows ? arrows : undefined, list: lists[i] })
    // What the other cells give towards the targets moves with the item: the rest of the cell it was chosen for.
    const aim = aimed?.rests[moved === undefined ? i : moved.from[i]]
    const read = readCell(cell, onArrows ? arrows : lists[i], index, { otherHaste: other[i], opts, ordered: onArrows, taken: taken[i], rest: rests?.[i], aim, surplus: surplus?.[i], wornRepeat: wornRepeatCells(planned).has(i) })
    if (onArrows && read.pick !== undefined) read.arrowForBow = true
    if (read.pick !== undefined && opts.locked?.[cell] === read.pick.row.key && cell !== 'AMMO') read.locked = true
    if (read.pick !== undefined) addTotals(totals, read.pick, opts, cell)
    byCell.set(cell, read)
  })
  return { byCell, totals }
}
