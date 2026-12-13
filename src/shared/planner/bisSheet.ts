// planner/bisSheet.ts — THE BEST IN SLOT SHEET: one item per cell of the character sheet, chosen by the
// player's own tier board (plans/2026-11-24-bis-sheet.md "The sheet" and "Version 2 design";
// requirements/bis-sheet.md).
//
// The asks it answers (Malkil, 2026-11-24): *"select classes, which limits what gear can be
// recommended to only items that are usable"*; *"The BiS recommendations should be based upon the
// weights given to these stats"*; *"respect Lore Equipped when determining if multiple of a single
// item can be equipped"*; *"weapon ratios should never be considered for either of the two ANY
// slots"*. The scoring is `tierWeights.ts`; the exact choice is `bisSearch.ts`; caps are
// `bisCaps.ts`; this file builds the candidates per cell and reads the answer back.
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
import { capsBind, cappedValue, countedBeside, improveUnderCaps, pastCapPoints, restOfEach, sumLoadout, type CapCell, type CapRules, type FoldedCap, type LoadoutRest } from './bisCaps'
import { searchLoadout, type SearchCandidate, type SearchCell } from './bisSearch'
import { itemLikeness } from './itemLikeness'
import { gearHandedness } from './roleWeights'
import { roomFor, type AttributeSum } from './statOutside'
import { HARD_STAT_CAPS, WORN_CAPS, isAttribute, type Attribute, type StatCap, type StatCaps } from './statCaps'
import { unusableReasons } from './usability'
import { CHIP_KEYS, RATIO_CHIPS, activeChips, isRatioChip, tierWeight, type TierChip, type TierSetup } from './tierChips'
import { cellRatio, chipUnit, round3, tierTerms, type Conversions, type TierModel, type TierTerm } from './tierWeights'
import { PLAN_SLOTS, equipSlotOf, isAnyCell, type PlanSlotId } from './types'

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
  /** SECONDARY left empty because a two-hander sits in PRIMARY */
  closedByTwoHander?: true
  /** AMMO holds the best arrow because RANGE holds a bow; runners-up are the next arrows */
  arrowForBow?: true
}

export interface BisSheet {
  cells: BisCell[]
  /** the loadout's points, haste counted once, caps applied */
  total: number
  /** the loadout's value per chip (HASTE is the best single haste; ratios left out) */
  totals: Partial<Record<TierChip, number>>
  /** how many cells have an item */
  filled: number
}

/** How many candidates per cell the exact search tries. Runners-up read the full list. */
export const SEARCH_WIDTH = 12
/** How many per cell the caps pass may move between (plus the best by uncapped stats). */
const CAP_WIDTH = 30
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

/** Does this row go in this cell at all? */
function fitsCell(row: GearRow, cell: PlanSlotId): boolean {
  if (isAnyCell(cell)) return true
  const slot = equipSlotOf(cell)
  if (slot === null || !row.slots.includes(slot)) return false
  return !(slot === 'SECONDARY' && gearHandedness(row.skill) === '2h')
}

/** One scored candidate, with what the readout and the caps pass need beside the search's numbers. */
interface Scored extends SearchCandidate {
  row: GearRow
  terms: TierTerm[]
  /** its stats + its own positive haste, as if alone: the order the cell lists it in after `prio` */
  display: number
  /** the damage-first ratio (`damageFirst`); `base` carries it times `DAMAGE_FIRST` for the search */
  prio: number
  /** its stated stats, for the attribute caps the caps pass reads */
  attrs: GearRow['stats']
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
export type CellBeside = Pick<BisCell, 'otherHaste' | 'rest'>

/** A term as it counts beside the rest of the loadout: past a cap, at the cap's `over` rate. */
function besideRest(term: TierTerm, row: GearRow, rest: LoadoutRest | undefined): TierTerm {
  if (rest === undefined || term.value === 0) return term
  const counted = countedBeside(term, row.stats, rest)
  return Math.abs(counted - term.value) < 1e-6 ? term : { ...term, counted, points: (term.points * counted) / term.value }
}

/** What each card, each runner-up and the worn compare read, so the three can never disagree. `beside`: the cell itself. */
export function cellScore(row: GearRow, cell: PlanSlotId, beside: CellBeside, opts: Pick<BisOptions, 'setup' | 'model' | 'classes' | 'hasteRoom'>): CellScore {
  const { otherHaste, rest } = beside
  const terms = tierTerms(row, { model: opts.model, setup: opts.setup, slot: cell, classes: opts.classes, skipHaste: true }).map((t) => besideRest(t, row, rest))
  const counted = hasteCounted(row.stats.HASTE ?? 0, otherHaste, itemHasteCap(opts))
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
    const terms = tierTerms(row, ctx)
    const stats = round3(terms.reduce((sum, t) => sum + t.points, 0))
    const haste = underCap(row.stats.HASTE ?? 0, cap)
    const prio = damageFirst(row, cell, opts)
    out.push({ key: row.key, row, terms, base: stats + prio * DAMAGE_FIRST, prio, haste, copies: copiesOf(row, opts.owned ?? (isObtainable(row) ? undefined : opts.held)), twoHand: gearHandedness(row.skill) === '2h', bow: isBow(row), attrs: row.stats, display: round3(stats + Math.max(0, haste) * rate) })
  }
  return out.sort((a, b) => b.prio - a.prio || b.display - a.display || a.row.name.localeCompare(b.row.name))
}

/** AMMO's arrows best-first: DMG with elemental damage at its weight (`bisArrows.ts`), then the score, then the name. */
function arrowList(list: readonly Scored[]): Scored[] {
  return list.filter((s) => isArrow(s.row)).sort((a, b) => arrowRank(b.row) - arrowRank(a.row) || b.display - a.display || a.row.name.localeCompare(b.row.name))
}

/** Out whatever the character holds: the player excluded it, it is gone at the next camp, or no player wears it. */
function neverPlaced(row: GearRow, excluded: ReadonlySet<string> | undefined): boolean {
  return excluded?.has(row.key) === true || isTemporary(row) || row.noClass === true
}

/**
 * THE ROW GATE: may the sheet use this row at all? Dropped before any scoring (owner, 2026-11-25: *"we
 * simply need to just ignore items that are impossible to get before we even start our
 * calculation"*):
 *   - an item the player excluded (`BisOptions.excluded`; Malkil, 2026-12-12), always, held or worn too;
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
export function bisAdmits(row: GearRow, gate: Pick<BisOptions, 'classes' | 'deity' | 'admit' | 'owned' | 'held' | 'excluded'>): boolean {
  if (neverPlaced(row, gate.excluded)) return false
  if (gate.owned !== undefined && (gate.owned.get(row.key) ?? 0) <= 0) return false
  if (!usableBy(row, gate.classes, gate.deity)) return false
  const holds = ((gate.owned ?? gate.held)?.get(row.key) ?? 0) > 0
  return holds || (isObtainable(row) && (gate.admit === undefined || gate.admit(row)))
}

/** The rows the sheet may use at all, dropped before any scoring. */
function admitted(opts: BisOptions): GearRow[] {
  return opts.rows.filter((row) => bisAdmits(row, opts))
}

/** PRIMARY before SECONDARY, so the two-hander rule sees the hand first; ANY cells last. */
function searchOrder(): PlanSlotId[] {
  const hands: PlanSlotId[] = ['PRIMARY', 'SECONDARY']
  return [...hands, ...PLAN_SLOTS.filter((c) => !hands.includes(c) && !isAnyCell(c)), ...PLAN_SLOTS.filter(isAnyCell)]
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
    if (cap === undefined || isRatioChip(chip) || setup.board[chip] === 'Off') continue
    if (chip !== 'HASTE') caps.set(chip, cap)
    perValue.set(chip, chipRate(opts, chip))
  }
  const folded = foldedCaps(opts, statCaps, perValue)
  if (perValue.size === 0) return undefined
  return { caps, perValue, folded, prioWeight: DAMAGE_FIRST, hastePerPercent: hastePerPercent(opts), hasteCap: itemHasteCap(opts) }
}

/** Each cell's pool for the caps pass: the best by full score, plus the best by uncapped stats. */
function capPool(list: readonly Scored[], rules: CapRules): Scored[] {
  const uncapped = (s: Scored): number => s.terms.filter((t) => !rules.caps.has(t.chip)).reduce((sum, t) => sum + t.points, 0)
  const extra = [...list].sort((a, b) => uncapped(b) - uncapped(a)).slice(0, SEARCH_WIDTH)
  return [...new Set([...list.slice(0, CAP_WIDTH), ...extra])]
}

/** What the caps pass reads: the caps, the bow's arrow, and each list at the past-the-cap prices when a cap binds. */
interface CapsPass {
  rules: CapRules
  arrow: Scored | undefined
  surplus?: readonly (readonly Scored[])[]
}

/** The choice under caps, as indices into each cell's full list; the loadout's capped value. A placed arrow stays in its pool. */
function solveWithCaps(lists: readonly Scored[][], start: readonly number[], { rules, arrow, surplus }: CapsPass): { choice: number[]; total: number } {
  const pools = lists.map((list, i) => {
    const placed = start[i] >= 0 ? [list[start[i]]] : []
    return [...new Set([...capPool(list, rules), ...(surplus?.[i].slice(0, SEARCH_WIDTH) ?? []), ...placed])]
  })
  const cells: CapCell[] = searchOrder().map((cell, i) => ({
    list: pools[i],
    isPrimary: cell === 'PRIMARY',
    isSecondary: cell === 'SECONDARY',
    isRange: cell === 'RANGE',
    ...(cell === 'AMMO' && arrow !== undefined ? { arrowKey: arrow.key } : {})
  }))
  const choice = start.map((idx, i) => (idx < 0 ? -1 : pools[i].indexOf(lists[i][idx])))
  const total = improveUnderCaps(cells, choice, rules)
  const out = choice.map((j, i) => (j < 0 ? -1 : lists[i].indexOf(pools[i][j])))
  // A bow the pass moved in keeps the bow rule too: its arrow goes in AMMO, priced under the caps.
  const ammo = searchOrder().indexOf('AMMO')
  const before = out[ammo]
  withArrow(out, lists, arrow, [searchOrder().indexOf('RANGE'), ammo])
  if (arrow === undefined || out[ammo] === before) return { choice: out, total }
  const priced = cells.map((c, i) => (i === ammo && !c.list.includes(arrow) ? { ...c, list: [...c.list, arrow] } : c))
  return { choice: out, total: cappedValue(priced, out.map((idx, i) => (idx < 0 ? -1 : priced[i].list.indexOf(lists[i][idx]))), rules) }
}

/** How far down a cell's list the runners-up are re-scored against the loadout's haste before the top five are kept. */
const RUNNER_POOL = 40

interface CellReading {
  otherHaste: number
  opts: BisOptions
  ordered?: boolean
  taken?: ReadonlySet<string>
  rest?: LoadoutRest
  /** the cell's list at the past-the-cap prices, when a cap binds */
  surplus?: readonly Scored[]
}

/** One cell read back; `ordered` keeps the list's own order for the runners-up (the arrows, by damage). */
function readCell(cell: PlanSlotId, list: readonly Scored[], index: number, { otherHaste, opts, ordered, taken, rest, surplus }: CellReading): BisCell {
  const picked = index >= 0 ? list[index] : undefined
  const free = (from: readonly Scored[]): Scored[] => from.filter((s) => s !== picked && !(taken?.has(s.key) ?? false)).slice(0, RUNNER_POOL)
  // Past a cap, the best by full price are not the best here: the best at the past-the-cap prices compete too.
  const scored = [...new Set([...free(list), ...(surplus === undefined || ordered === true ? [] : free(surplus))])]
    .map((s) => {
      const c = cellScore(s.row, cell, { otherHaste, rest }, opts)
      return { row: s.row, score: c.score, hasteCounted: c.hasteCounted, ...(s.prio > 0 ? { damageFirst: s.prio } : {}) }
    })
  if (ordered !== true) scored.sort((a, b) => (b.damageFirst ?? 0) - (a.damageFirst ?? 0) || b.score - a.score || a.row.name.localeCompare(b.row.name))
  const runnersUp = scored.slice(0, RUNNERS_UP)
  const base = { cell, runnersUp, otherHaste, ...(rest === undefined ? {} : { rest }) }
  if (picked === undefined) return base
  const c = cellScore(picked.row, cell, base, opts)
  const reasons = c.terms.filter((t) => t.points > 0).slice(0, REASONS)
  const pick = { row: picked.row, score: c.score, hasteCounted: c.hasteCounted, reasons, ...(picked.prio > 0 ? { damageFirst: picked.prio } : {}) }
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

/** Per cell, the best positive haste among the picks in every OTHER cell. */
function othersHaste(picks: readonly (Scored | undefined)[]): number[] {
  return picks.map((_, i) => picks.reduce((best, p, j) => (j === i || p === undefined ? best : Math.max(best, p.haste)), 0))
}

/** What one picked item gives, added into the loadout's totals. */
function addTotals(totals: Partial<Record<TierChip, number>>, row: GearRow, opts: BisOptions): void {
  const values = opts.model.valuesOf(row)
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
    if (i < 0 || j < 0 || hit(cells[j], a) + hit(cells[i], b) <= hit(cells[i], a) + hit(cells[j], b) + 1e-9) continue
    const first = cells[i]
    cells[i] = { ...cells[j], cell: a }
    cells[j] = { ...first, cell: b }
  }
  return { ...sheet, cells }
}

/**
 * The indices into a cell's list the exact search tries: its top `SEARCH_WIDTH`, and in PRIMARY the top
 * `SEARCH_WIDTH` of EACH kind (one-handed or not, two-handed), in RANGE of bows and of the rest. The
 * search's variants filter PRIMARY to one kind and RANGE to the other, so a cut taken before that
 * filter could leave a variant nothing: on a board with both ratios in S, twelve two-handers above the
 * best one-hander's ratio left the one-hander variant no main hand, and a two-hander won PRIMARY
 * against a pair that out-scored it (found 2026-12-12 replaying the owner's board).
 */
function searchIndices(cell: PlanSlotId, list: readonly Scored[]): number[] {
  const split = cell === 'PRIMARY' ? (s: Scored) => s.twoHand : cell === 'RANGE' ? (s: Scored) => s.bow === true : undefined
  if (split === undefined) return list.slice(0, SEARCH_WIDTH).map((_, i) => i)
  const kinds = [0, 0]
  const out: number[] = []
  list.forEach((s, i) => {
    const k = split(s) ? 1 : 0
    if (kinds[k] < SEARCH_WIDTH) {
      kinds[k]++
      out.push(i)
    }
  })
  return out
}

/**
 * The exact search over the top `SEARCH_WIDTH` per cell (AMMO offered `arrow` for a bow), as indices into
 * each cell's full list, the arrow's index read back onto AMMO's list when the bow variant won. No caps.
 */
function exactLoadout(order: readonly PlanSlotId[], lists: readonly Scored[][], arrow: Scored | undefined, opts: BisOptions): { choice: number[]; total: number } {
  const pools = order.map((cell, i) => searchIndices(cell, lists[i]))
  const cells: SearchCell[] = order.map((cell, i) => ({
    candidates: pools[i].map((j) => lists[i][j]),
    isPrimary: cell === 'PRIMARY',
    isSecondary: cell === 'SECONDARY',
    isRange: cell === 'RANGE',
    ...(cell === 'AMMO' && arrow !== undefined ? { arrow } : {})
  }))
  const exact = searchLoadout(cells, { perPercent: hastePerPercent(opts) })
  const ammo = order.indexOf('AMMO')
  const start = exact.choice.map((idx, i) => (exact.bow && i === ammo && idx >= 0 && arrow !== undefined ? lists[i].indexOf(arrow) : idx >= 0 ? pools[i][idx] : idx))
  const total = exact.total + withArrow(start, lists, arrow, [order.indexOf('RANGE'), ammo])
  return { choice: start, total }
}

/** Each list at the past-the-cap prices (`bisCaps.pastCapPoints`), best first; `twin` gives the entry it came from. */
function atSurplusPrices(lists: readonly Scored[][], choice: readonly number[], rules: CapRules): { lists: Scored[][]; twin: Map<Scored, Scored> } | undefined {
  const cells: CapCell[] = lists.map((list) => ({ list, isPrimary: false, isSecondary: false }))
  if (!capsBind(cells, choice, rules)) return undefined
  const sums = sumLoadout(cells, choice, rules)
  const twin = new Map<Scored, Scored>()
  const priced = lists.map((list) =>
    list
      .map((s) => {
        const base = pastCapPoints(s, s.base, sums, rules)
        const copy = { ...s, base, display: s.display + base - s.base }
        twin.set(copy, s)
        return copy
      })
      .sort((a, b) => b.prio - a.prio || b.display - a.display || a.row.name.localeCompare(b.row.name))
  )
  return { lists: priced, twin }
}

/**
 * The loadout, as indices into each cell's full list: the exact search, then the caps pass. When a cap
 * binds, the exact search runs a second time at the past-the-cap prices and the better of the two
 * ends wins; `surplus` is that order, for the runners-up.
 */
function chooseLoadout(order: readonly PlanSlotId[], lists: readonly Scored[][], arrow: Scored | undefined, opts: BisOptions): { choice: number[]; total: number; surplus?: Scored[][]; rules?: CapRules } {
  const rules = capRules(opts)
  const exact = exactLoadout(order, lists, arrow, opts)
  if (rules === undefined) return exact
  const priced = atSurplusPrices(lists, exact.choice, rules)
  if (priced === undefined) return { ...solveWithCaps(lists, exact.choice, { rules, arrow }), rules }
  const { twin } = priced
  const back = (s: Scored): Scored => twin.get(s) ?? s
  const surplus = priced.lists.map((list) => list.map(back))
  const arrowTwin = arrow === undefined ? undefined : priced.lists[order.indexOf('AMMO')].find((s) => back(s) === arrow)
  const again = exactLoadout(order, priced.lists, arrowTwin, opts).choice.map((idx, i) => (idx < 0 ? -1 : lists[i].indexOf(surplus[i][idx])))
  const ends = [exact.choice, again].map((start) => solveWithCaps(lists, start, { rules, arrow, surplus }))
  return { ...(ends[1].total > ends[0].total + 1e-6 ? ends[1] : ends[0]), surplus, rules }
}

/** A bow whose AMMO came back empty (an arrow scores nothing on most boards) still gets its arrow when a copy is free; returns its points. */
function withArrow(choice: number[], lists: readonly Scored[][], arrow: Scored | undefined, [range, ammo]: readonly [number, number]): number {
  if (arrow === undefined || choice[ammo] >= 0 || choice[range] < 0 || lists[range][choice[range]].bow !== true) return 0
  if (choice.filter((idx, i) => idx >= 0 && lists[i][idx].key === arrow.key).length >= arrow.copies) return 0
  choice[ammo] = lists[ammo].indexOf(arrow)
  return arrow.base
}

/**
 * THE SHEET. Scores every admitted row once per cell, chooses the loadout (`chooseLoadout`), and reads
 * the answer in `PLAN_SLOTS` order. With a bow in RANGE, AMMO is read off the arrows, best damage first.
 */
export function buildBisSheet(opts: BisOptions): BisSheet {
  const rows = admitted(opts)
  const order = searchOrder()
  const lists = order.map((cell) => scoreCell(cell, rows, opts))
  const [ammo, range] = [order.indexOf('AMMO'), order.indexOf('RANGE')]
  const arrows = arrowList(lists[ammo])
  const { choice, total, surplus, rules } = chooseLoadout(order, lists, arrows.at(0), opts)
  const bowUp = choice[range] >= 0 && lists[range][choice[range]].bow === true
  const byCell = new Map<PlanSlotId, BisCell>()
  const totals: Partial<Record<TierChip, number>> = {}
  const other = othersHaste(order.map((_, i) => (choice[i] >= 0 ? lists[i][choice[i]] : undefined)))
  const planned = order.map((_, i) => (choice[i] >= 0 ? lists[i][choice[i]] : undefined))
  const taken = takenElsewhere(order, planned, opts)
  const rests = rules === undefined ? undefined : restOfEach(planned, rules)
  order.forEach((cell, i) => {
    const onArrows = bowUp && i === ammo && arrows.length > 0
    const index = onArrows && choice[i] >= 0 ? arrows.indexOf(lists[i][choice[i]]) : choice[i]
    const read = readCell(cell, onArrows ? arrows : lists[i], index, { otherHaste: other[i], opts, ordered: onArrows, taken: taken[i], rest: rests?.[i], surplus: surplus?.[i] })
    if (onArrows && read.pick !== undefined) read.arrowForBow = true
    if (read.pick !== undefined) addTotals(totals, read.pick.row, opts)
    byCell.set(cell, read)
  })
  if (totals.HASTE !== undefined) totals.HASTE = underCap(totals.HASTE, itemHasteCap(opts))
  const secondary = byCell.get('SECONDARY')
  if (secondary !== undefined && gearHandedness(byCell.get('PRIMARY')?.pick?.row.skill) === '2h') secondary.closedByTwoHander = true
  const cellsOut = PLAN_SLOTS.map((cell) => byCell.get(cell) ?? { cell, runnersUp: [], otherHaste: 0 })
  // The damage-first weight ranks; it is no part of what the loadout is worth.
  const ranked = order.reduce((sum, _, i) => sum + (choice[i] >= 0 ? lists[i][choice[i]].prio : 0), 0)
  return { cells: cellsOut, total: round3(total - ranked * DAMAGE_FIRST), totals, filled: cellsOut.filter((c) => c.pick !== undefined).length }
}
