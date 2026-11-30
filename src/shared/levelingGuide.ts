// shared/levelingGuide.ts — the Leveling guide's pure logic (owner, 2026-11-28;
// docs/community/requirements/leveling-zones.md). Rate rows in, ranked cells, a route and the
// Dungeon Crawl token picks out. Its one import is the cap, which FOLLOWS THE DATE (owner,
// 2026-11-29: "sure we can follow the date"): 50, then 55 from Rulers of Kunark, read at each call.
//
// LEVELS ARE LABELED BY THE DING. A levels row carries the level dinged; a gold or motes row the
// level the player WAS at (ding = level + 1). A range "a-b" holds the dings a+1..b; the cap's own
// number ("50", "55" from Kunark) is time spent at the cap. Never zoneHistory's stated-level
// series: it files a climb restarted at 11 under its loadout's highest level (the "Befallen at 44"
// report, 2026-11-28).
//
// Every kind of content ranks together (D0 to D4, Dungeon Crawl): the point is the fastest option
// (owner, 2026-11-28).

import { levelCapNow } from './eraScope'

export type GuideMode = 'S' | 'G'
/** Solo, group, or both summed. */
export type GuidePick = 'A' | GuideMode
export type GuideView = 'levels' | 'gold' | 'potential'
export type GroupBy = 1 | 2 | 3 | 5

export const GUIDE_VIEWS: readonly GuideView[] = ['levels', 'gold', 'potential']
export const GUIDE_PICKS: readonly GuidePick[] = ['S', 'G', 'A']
export const GROUP_BYS: readonly GroupBy[] = [1, 2, 3, 5]

/** The level cap the ranges stop at, today's (`eraScope.levelCapNow`); was `LEVEL_CAP = 50`. */
export const guideLevelCap = (): number => levelCapNow()
/** The column for time at the cap (gold and Major Potential: no dings there), "50" then "55". */
export const atCapColumn = (): string => String(levelCapNow())

/** [zone, ding level, S|G, levels gained, active hours] */
export type LevelRow = readonly [string, number, GuideMode, number, number]
/** [zone, level the player was at, S|G, active hours, pp coin + auto-sold, pp kept loot at best vendor] */
export type GoldRow = readonly [string, number, GuideMode, number, number, number]
/** [zone, level the player was at, Major Potential looted] */
export type MoteRow = readonly [string, number, number]
/** [zone, Dungeon Crawl runs, average minutes per run] */
export type CrawlRow = readonly [string, number, number]

export interface GuideData {
  levels: readonly LevelRow[]
  gold: readonly GoldRow[]
  motes: readonly MoteRow[]
  dc: readonly CrawlRow[]
}

// ---- reading the bundled data -------------------------------------------------------------------

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isMode = (v: unknown): boolean => v === 'S' || v === 'G'
const isZone = (v: unknown): boolean => typeof v === 'string' && v !== ''

function rowsOf<T>(raw: unknown, ok: (r: readonly unknown[]) => boolean): T[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((r: unknown): r is T => Array.isArray(r) && ok(r as unknown[]))
}

/** The four row lists of a guide file; a malformed row is dropped, a missing list is empty. */
export function parseGuideData(raw: unknown): GuideData {
  const o = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    levels: rowsOf<LevelRow>(o.levels, (r) => isZone(r[0]) && isNum(r[1]) && isMode(r[2]) && isNum(r[3]) && isNum(r[4])),
    gold: rowsOf<GoldRow>(
      o.gold,
      (r) => isZone(r[0]) && isNum(r[1]) && isMode(r[2]) && isNum(r[3]) && isNum(r[4]) && isNum(r[5])
    ),
    motes: rowsOf<MoteRow>(o.motes, (r) => isZone(r[0]) && isNum(r[1]) && isNum(r[2])),
    dc: rowsOf<CrawlRow>(o.dc, (r) => isZone(r[0]) && isNum(r[1]) && isNum(r[2]))
  }
}

// ---- zone names -----------------------------------------------------------------------------------

/** The game's printed names: "Befallen 4 (Refined)" is difficulty 4; no suffix is D0. */
const TIER_SUFFIX = / (\d) \((?:Refined|Fused|Adaptive|Awakened)\)$/
/** "The Plane of Hate - Group", "The Plane of Fear - Solo 4 (Refined)": a Dungeon Crawl. */
const CRAWL_NAME = / - (?:Solo|Group)\b/

export type ZoneKind = 'D0' | 'D1' | 'D2' | 'D3' | 'D4' | 'DC'

export function zoneKind(zone: string): ZoneKind {
  if (CRAWL_NAME.test(zone)) return 'DC'
  const m = TIER_SUFFIX.exec(zone)
  return m ? (`D${m[1] ?? '0'}` as ZoneKind) : 'D0'
}

/** The zone without its " N (Word)" difficulty suffix. */
export function baseZoneName(zone: string): string {
  return zone.replace(TIER_SUFFIX, '')
}

// ---- level ranges ---------------------------------------------------------------------------------

/** The range a ding falls in: "a-b" holds dings a+1..b. By 3 the last range is "48-50" at cap 50. */
export function rangeOf(ding: number, by: GroupBy): string {
  const top = Math.ceil(ding / by) * by
  return `${String(Math.max(1, top - by))}-${String(Math.min(guideLevelCap(), top))}`
}

/** The column of a gold or motes row, whose level is the one the player was at. */
export function farmRange(level: number, by: GroupBy): string {
  return level >= guideLevelCap() ? atCapColumn() : rangeOf(level + 1, by)
}

export function levelRanges(by: GroupBy): string[] {
  const out: string[] = []
  const cap = guideLevelCap()
  for (let ding = 2; ding <= cap; ding++) {
    const r = rangeOf(ding, by)
    if (out[out.length - 1] !== r) out.push(r)
  }
  return out
}

export function guideColumns(view: GuideView, by: GroupBy): string[] {
  return view === 'levels' ? levelRanges(by) : [...levelRanges(by), atCapColumn()]
}

// ---- the table ------------------------------------------------------------------------------------

/** A zone needs this much time in a cell to rank (default of the player's "Time in zone: 5+ min"). */
export const MIN_HOURS = 5 / 60
/** ...and, in Levels, this many levels gained there (default of "Levels gained: 0.5+"). */
export const MIN_LEVELS = 0.5
/** "any" time still needs this much (18 s): a rate over no time is not a rate. */
export const ANY_HOURS = 0.005
/** The player's choices (owner, 2026-11-28: "no fixed 15-minute floor: some zones take less"). */
export const MIN_MINUTES_CHOICES: readonly number[] = [0, 5, 10, 15]
export const MIN_LEVELS_CHOICES: readonly number[] = [0, 0.5, 1, 2, 3]

export interface GuideSide {
  amount: number
  hours: number
}

export interface GuideCell {
  zone: string
  col: string
  solo: GuideSide
  group: GuideSide
  /** Major Potential looted (Potential view) */
  motes: number
  /** under the solo/group pick (Potential: motes over all hours) */
  amount: number
  hours: number
  rate: number
  ranked: boolean
  soloRate: number | null
  groupRate: number | null
  /** All: the cell had only solo or only group time */
  only: GuideMode | null
}

export interface GuideOptions {
  view: GuideView
  pick: GuidePick
  by: GroupBy
  /** Gold counts kept loot at a best-faction vendor's price */
  kept: boolean
  /** a cell's minimum active hours to rank; default MIN_HOURS */
  minHours?: number
  /** Levels: a cell's minimum levels gained to rank; default MIN_LEVELS */
  minLevels?: number
  /** keep only each range's fastest zone: the path alone (owner, 2026-11-28: "hide not as good ...
   *  so i can focus on the leveling path only") */
  bestOnly?: boolean
}

export interface GuideTable {
  columns: string[]
  /** every zone and column the data holds */
  cells: GuideCell[]
  /** the cells that rank under the options */
  shown: GuideCell[]
  best: Map<string, GuideCell>
  /** zones with a ranked cell, by their first column, then name */
  zones: string[]
  /** zones that win at least one column */
  winners: Set<string>
  /** only the winners are shown (`GuideOptions.bestOnly`) */
  bestOnly: boolean
}

const side = (): GuideSide => ({ amount: 0, hours: 0 })

type Acc = Pick<GuideCell, 'zone' | 'col' | 'solo' | 'group' | 'motes'>

function accumulate(data: GuideData, o: GuideOptions): Map<string, Acc> {
  const m = new Map<string, Acc>()
  const at = (zone: string, col: string): Acc => {
    const k = `${zone}|${col}`
    let e = m.get(k)
    if (!e) m.set(k, (e = { zone, col, solo: side(), group: side(), motes: 0 }))
    return e
  }
  const add = (e: Acc, mode: GuideMode, amount: number, hours: number): void => {
    const s = mode === 'S' ? e.solo : e.group
    s.amount += amount
    s.hours += hours
  }
  if (o.view === 'levels') {
    for (const [zone, ding, mode, lv, h] of data.levels) add(at(zone, rangeOf(ding, o.by)), mode, lv, h)
    return m
  }
  for (const [zone, lvl, mode, h, coin, kept] of data.gold) {
    add(at(zone, farmRange(lvl, o.by)), mode, coin + (o.kept ? kept : 0), h)
  }
  if (o.view === 'potential') {
    for (const [zone, lvl, n] of data.motes) {
      const e = m.get(`${zone}|${farmRange(lvl, o.by)}`)
      if (e) e.motes += n
    }
  }
  return m
}

function passes(s: GuideSide, o: GuideOptions): boolean {
  const minLevels = o.view === 'levels' ? (o.minLevels ?? MIN_LEVELS) : 0
  return s.hours >= Math.max(ANY_HOURS, o.minHours ?? MIN_HOURS) && s.amount > 0 && s.amount >= minLevels
}

function toCell(e: Acc, o: GuideOptions): GuideCell {
  const soloRate = o.view !== 'potential' && passes(e.solo, o) ? e.solo.amount / e.solo.hours : null
  const groupRate = o.view !== 'potential' && passes(e.group, o) ? e.group.amount / e.group.hours : null
  const both = { amount: e.solo.amount + e.group.amount, hours: e.solo.hours + e.group.hours }
  const picked = o.view === 'potential' ? { amount: e.motes, hours: both.hours } : o.pick === 'A' ? both : o.pick === 'S' ? e.solo : e.group
  const only = o.pick !== 'A' || o.view === 'potential' ? null : e.solo.hours <= 0 ? 'G' : e.group.hours <= 0 ? 'S' : null
  return {
    ...e,
    amount: picked.amount,
    hours: picked.hours,
    rate: picked.hours > 0 ? picked.amount / picked.hours : 0,
    ranked: passes(picked, o),
    soloRate,
    groupRate,
    only
  }
}

/** Every zone against every level range, the winner of each range. */
export function buildGuide(data: GuideData, o: GuideOptions): GuideTable {
  const columns = guideColumns(o.view, o.by)
  const cells = [...accumulate(data, o).values()].map((e) => toCell(e, o))
  const ranked = cells.filter((c) => c.ranked)
  const best = new Map<string, GuideCell>()
  for (const c of ranked) {
    const b = best.get(c.col)
    if (!b || c.rate > b.rate) best.set(c.col, c)
  }
  const bestOnly = o.bestOnly === true
  const shown = bestOnly ? ranked.filter((c) => best.get(c.col) === c) : ranked
  const first = new Map<string, number>()
  for (const c of shown) {
    const i = columns.indexOf(c.col)
    first.set(c.zone, Math.min(first.get(c.zone) ?? i, i))
  }
  const zones = [...first.keys()].sort((a, b) => (first.get(a) ?? 0) - (first.get(b) ?? 0) || a.localeCompare(b))
  return { columns, cells, shown, best, zones, winners: new Set([...best.values()].map((c) => c.zone)), bestOnly }
}

/** One column's zones, fastest first. Levels and Gold rank by the better of solo and group. */
export function rankColumn(table: GuideTable, col: string, view: GuideView): GuideCell[] {
  if (table.bestOnly) {
    const b = table.best.get(col)
    return b ? [b] : []
  }
  if (view === 'potential') return table.shown.filter((c) => c.col === col).sort((a, b) => b.rate - a.rate)
  const top = (c: GuideCell): number => Math.max(c.soloRate ?? 0, c.groupRate ?? 0)
  return table.cells
    .filter((c) => c.col === col && (c.soloRate !== null || c.groupRate !== null))
    .sort((a, b) => top(b) - top(a))
}

/** The range to show first: the stored pick while it still exists, else the first with a winner. */
export function pickColumn(table: GuideTable, stored: string | null): string | null {
  if (stored !== null && table.columns.includes(stored)) return stored
  return table.columns.find((c) => table.best.has(c)) ?? table.columns[0] ?? null
}

// ---- the fastest route ----------------------------------------------------------------------------

/** A level's winner needs 10+ minutes and 0.5+ levels there. */
export const ROUTE_MIN_HOURS = 10 / 60
export const ROUTE_MIN_LEVELS = 0.5
/** A one-level band folds into its neighbour unless it is this much faster than that zone there. */
export const ROUTE_KEEP_FASTER = 1.15

export interface RouteBand {
  /** the band covers dings from+1..to: "from-to" */
  from: number
  to: number
  zone: string
  rate: number | null
  hours: number
}

type PerLevel = Map<number, Map<string, GuideSide>>
interface Win {
  ding: number
  zone: string | null
  rate: number | null
}
interface Span {
  s: number
  e: number
  zone: string | null
}

function perLevel(rows: readonly LevelRow[], pick: GuidePick): PerLevel {
  const out: PerLevel = new Map()
  for (const [zone, ding, mode, lv, h] of rows) {
    if (pick !== 'A' && mode !== pick) continue
    let m = out.get(ding)
    if (!m) out.set(ding, (m = new Map<string, GuideSide>()))
    const e = m.get(zone) ?? side()
    e.amount += lv
    e.hours += h
    m.set(zone, e)
  }
  return out
}

function levelWinners(cells: PerLevel): Win[] {
  const wins: Win[] = []
  const cap = guideLevelCap()
  for (let ding = 2; ding <= cap; ding++) {
    let best: Win = { ding, zone: null, rate: null }
    for (const [zone, s] of cells.get(ding) ?? new Map<string, GuideSide>()) {
      if (s.hours < ROUTE_MIN_HOURS || s.amount < ROUTE_MIN_LEVELS) continue
      const rate = s.amount / s.hours
      if (best.rate === null || rate > best.rate) best = { ding, zone, rate }
    }
    // no winner at a level: stay in the zone before it
    best.zone ??= wins.at(-1)?.zone ?? null
    wins.push(best)
  }
  return wins
}

function spans(wins: readonly Win[]): Span[] {
  const out: Span[] = []
  for (const w of wins) {
    const last = out.at(-1)
    if (last?.zone === w.zone) last.e = w.ding
    else out.push({ s: w.ding, e: w.ding, zone: w.zone })
  }
  return out
}

/** The zone a one-level band would fold into: the shared neighbour, else the longer one. */
function neighbourZone(p: Span | undefined, n: Span | undefined): string | null {
  if (p && n) return p.zone === n.zone || p.e - p.s >= n.e - n.s ? p.zone : n.zone
  return (p ?? n)?.zone ?? null
}

function rateAt(cells: PerLevel, ding: number, zone: string): number | null {
  const e = cells.get(ding)?.get(zone)
  return e !== undefined && e.hours > 0 ? e.amount / e.hours : null
}

function sameZone(p: Span | undefined, n: Span | undefined): boolean {
  if (!p || !n) return false
  return p.zone === n.zone
}

/** The zone a one-level band folds into, or null when it stands: it folds unless it is 15%+
 *  faster than that zone at that level; with no rate for that zone there, only between two
 *  bands of the same zone. */
function foldTarget(i: number, bands: readonly Span[], w: Win, cells: PerLevel): string | null {
  const p = bands[i - 1]
  const n = bands[i + 1]
  const into = neighbourZone(p, n)
  if (into === null) return null
  const intoRate = rateAt(cells, w.ding, into)
  if (intoRate === null) return sameZone(p, n) ? into : null
  return w.rate !== null && w.rate < ROUTE_KEEP_FASTER * intoRate ? into : null
}

/** Fold one blip if any qualifies; true when one did. */
function foldOne(wins: Win[], cells: PerLevel): boolean {
  const bands = spans(wins)
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i]
    if (!b || b.s !== b.e || b.zone === null) continue
    const w = wins.find((x) => x.ding === b.s)
    const into = w ? foldTarget(i, bands, w, cells) : null
    if (w && into !== null) {
      w.zone = into
      return true
    }
  }
  return false
}

/** The fastest zone level by level, joined into bands, one-level blips folded. */
export function routeBands(rows: readonly LevelRow[], pick: GuidePick): { bands: RouteBand[]; folded: number } {
  const cells = perLevel(rows, pick)
  const wins = levelWinners(cells)
  let folded = 0
  while (foldOne(wins, cells)) folded++
  const bands: RouteBand[] = []
  for (const sp of spans(wins)) {
    if (sp.zone === null) continue
    let lv = 0
    let h = 0
    for (let d = sp.s; d <= sp.e; d++) {
      const e = cells.get(d)?.get(sp.zone)
      lv += e?.amount ?? 0
      h += e?.hours ?? 0
    }
    bands.push({ from: sp.s - 1, to: sp.e, zone: sp.zone, rate: h > 0 ? lv / h : null, hours: h })
  }
  return { bands, folded }
}

// ---- Dungeon Crawl reincarnation token ------------------------------------------------------------

/**
 * The zones whose Dungeon Crawls count toward a Dungeon Crawler's Reincarnation Token. CHANGES AT
 * RULERS OF KUNARK (Dec 8, 2026), when the list moves to Kunark dungeons (plans/2026-11-28-kunark-
 * readiness.md). The 5 crawls are 5 DIFFERENT zones (owner ruling 2026-11-28, MEASURED.md "XP per
 * kill"): the FAQ says "5 of 8"; the patch notes' "5 Dungeon Crawls in any of the following zones"
 * is looser wording. So the fastest token is the sum of the 5 fastest zones, never 5 x one zone.
 */
export const TOKEN_CRAWL_ZONES: readonly string[] = [
  'Permafrost Keep',
  'The Ruins of Old Guk',
  "Nagafen's Lair",
  'Kedge Keep',
  'The Ruins of Old Paineel',
  'The Plane of Hate',
  'The Plane of Fear',
  'Nektropos Castle'
]
export const TOKEN_CRAWLS = 5

export interface TokenZone {
  zone: string
  runs: number
  /** the fastest version run (D0 or a tier), by average minutes per run */
  fastest: { version: string; minutes: number } | null
  /** one of the fastest five */
  pick: boolean
}

/** A crawl zone's name without its difficulty and its Solo / Group instance mark. */
const crawlBase = (zone: string): string => baseZoneName(zone).replace(/ - (?:Solo|Group)$/, '')

/** The eight zones with the runs; a `hidden` zone is listed but never one of the fastest five. */
export function tokenZones(
  dc: readonly CrawlRow[],
  hidden: (zone: string) => boolean = () => false
): { zones: TokenZone[]; zonesRun: number; hoursPerToken: number | null } {
  const rows = TOKEN_CRAWL_ZONES.map((zone): TokenZone => {
    let fastest: TokenZone['fastest'] = null
    let runs = 0
    for (const [version, r, minutes] of dc) {
      if (crawlBase(version) !== zone || r < 1) continue
      runs += r
      if (!fastest || minutes < fastest.minutes) fastest = { version, minutes }
    }
    return { zone, runs, fastest, pick: false }
  })
  const run = rows.filter((r) => r.fastest).sort((a, b) => (a.fastest?.minutes ?? 0) - (b.fastest?.minutes ?? 0))
  const five = run.filter((r) => !hidden(r.zone)).slice(0, TOKEN_CRAWLS)
  for (const r of five) r.pick = true
  const minutes = five.reduce((sum, r) => sum + (r.fastest?.minutes ?? 0), 0)
  return {
    zones: [...run, ...rows.filter((r) => !r.fastest)],
    zonesRun: run.length,
    hoursPerToken: five.length === TOKEN_CRAWLS ? minutes / 60 : null
  }
}

// ---- words and numbers ----------------------------------------------------------------------------

export function guideUnit(view: GuideView): string {
  return view === 'levels' ? 'lv/hr' : view === 'gold' ? 'pp/hr' : 'per hr'
}

export function formatGuideRate(view: GuideView, rate: number): string {
  if (view === 'gold' && rate >= 10) return Math.round(rate).toLocaleString('en-US')
  return rate.toFixed(1)
}

export function formatGuideHours(hours: number): string {
  return hours < 1 ? `${String(Math.round(hours * 60))} min` : `${hours.toFixed(1)} h`
}

// ---- remembered settings --------------------------------------------------------------------------

/** Whose numbers: the player's log, the developer's route, or the log when it has data. */
export type GuideSource = 'auto' | 'log' | 'dev'
export const GUIDE_SOURCES: readonly GuideSource[] = ['auto', 'log', 'dev']
/** Levels/hr at base rate (reincarnation penalty and XP events divided out) or as recorded. */
/** Levels/hr at base rate (reincarnation penalty and XP events divided out), as recorded, or as the
 *  player's next climb would level (base / that climb's penalty). */
export type LevelRate = 'base' | 'raw' | 'next'
export const LEVEL_RATES: readonly LevelRate[] = ['base', 'raw', 'next']

/** The next climb's race and three classes, as the reincarnation lines name them. */
export interface NextClimb {
  race: string
  classes: [string, string, string]
}

export interface GuidePrefs {
  view: GuideView
  pick: GuidePick
  by: GroupBy
  kept: boolean
  source: GuideSource
  rate: LevelRate
  minMinutes: number
  minLevels: number
  col: string | null
  /** zones hidden: a printed name, or a base name for all its versions */
  hidden: string[]
  wishOnly: boolean
  merge: boolean
  /** per climb (`climbKey`), the reincarnations its penalty counts: an edit of the default */
  climbRanks: Record<string, number>
  next: NextClimb
  /** show only each range's fastest zone */
  bestOnly: boolean
}

export const DEFAULT_GUIDE_PREFS: GuidePrefs = {
  view: 'levels',
  pick: 'A',
  by: 5,
  kept: true,
  source: 'auto',
  rate: 'base',
  minMinutes: 5,
  minLevels: MIN_LEVELS,
  col: null,
  hidden: [],
  wishOnly: false,
  merge: false,
  climbRanks: {},
  next: { race: '', classes: ['', '', ''] },
  bestOnly: false
}

/** Reincarnations a penalty may count: +300% is the cap. */
export const MAX_CLIMB_RANK = 30

const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 80) : '')

function readRanks(v: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (v === null || typeof v !== 'object') return out
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_CLIMB_RANK) out[k.slice(0, 32)] = n
  }
  return out
}

function readNext(v: unknown): NextClimb {
  const o = (v !== null && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const c = Array.isArray(o.classes) ? (o.classes as unknown[]) : []
  return { race: str(o.race), classes: [str(c[0]), str(c[1]), str(c[2])] }
}

function oneOf<T>(v: unknown, list: readonly T[], dflt: T): T {
  return list.includes(v as T) ? (v as T) : dflt
}

/** Stored JSON to settings; a field that does not read takes its default. */
export function sanitizeGuidePrefs(raw: unknown): GuidePrefs {
  const o = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_GUIDE_PREFS
  return {
    view: oneOf(o.view, GUIDE_VIEWS, d.view),
    pick: oneOf(o.pick, GUIDE_PICKS, d.pick),
    by: oneOf(o.by, GROUP_BYS, d.by),
    kept: typeof o.kept === 'boolean' ? o.kept : d.kept,
    source: oneOf(o.source, GUIDE_SOURCES, d.source),
    rate: oneOf(o.rate, LEVEL_RATES, d.rate),
    minMinutes: oneOf(o.minMinutes, MIN_MINUTES_CHOICES, d.minMinutes),
    minLevels: oneOf(o.minLevels, MIN_LEVELS_CHOICES, d.minLevels),
    col: typeof o.col === 'string' ? o.col : null,
    hidden: Array.isArray(o.hidden) ? (o.hidden as unknown[]).map(str).filter((z) => z !== '').slice(0, 200) : [],
    wishOnly: o.wishOnly === true,
    merge: o.merge === true,
    climbRanks: readRanks(o.climbRanks),
    next: readNext(o.next),
    bestOnly: o.bestOnly === true
  }
}
