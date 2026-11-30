// spellSetSuggest.ts - A SUGGESTED SPELL SET FOR THE CLASSES AND LEVEL ON THE LINES TAB (fork #13, P1).
//
// The ask (fork #13): "If there's a way to suggest spell sets for the current level". The owner's
// reading of it (2026-11-29): "he wants to be able to say 'givve me the best Reincarnate buff set'
// or something and it give me the best for his level", "and also he wants it to recommend so he can
// manually pick it". So this is a list to memorize by hand. Nothing here, or anywhere in the app,
// writes a game file. Plan: docs/community/plans/2026-11-29-spell-sets.md.
//
// NOTHING IS RANKED HERE. Each kind is the Loadout tab's own answer, asked at the Lines tab's level:
//
//   BUFFS   - `loadoutCandidates` + `buildLoadout`: the best subset of buffs that can all stand at
//             once under the game's stacking rules (the player's own spell file when it answered),
//             best score first. Pet buffs are left out: they sit on the pet, not on the bar's owner.
//   HEALS   - `bestSpellsAt` (the Leveling tab's ranking) spent by `combatSet` over heal and HoT,
//   DAMAGE    and over DD, DoT and AE: the best of each table before any second pick.
//
// Two things are added, both from the Lines tab:
//
//   * CLASSES MERGE. Only a spell the Lines tab lists is offered: a rung any class you play has
//     outgrown is never suggested, even where another class still has it as its top rung (a
//     reincarnated character is one person with one bar).
//   * THE GEM COUNT. The list is trimmed to the gems a set holds (14, `SPELL_SET_GEMS`: the game's
//     file always writes 14, and the owner's level-50 character has 14 usable), and says how many
//     more the ranking had.
//
// The compare (a saved set against the Lines tab) walks the shipped ladders forward: a saved gem
// whose line has a newer rung you can memorize is named with it ("Healing -> Greater Healing").
//
// RANKS THE LOG HAS SEEN (built 2026-11-30; plan P1). A spell the log saw at rank N
// (`ObservedSpellRanksSnap`, joined by line) is valued at rank N by the same readers the Leveling
// and Loadout tabs use: `bestSpellsAt`'s `observed` for heals and damage, `loadoutCandidates`'
// `tierOf` for buffs (`spellScale.ts` holds the arithmetic). THE RULE for an upgraded OLDER rung
// (one the Lines tab hides because a newer rung replaces it): it takes its line's gem when its
// ranked value is strictly higher than the newer rung's (read at the newer rung's own seen rank, or
// base), in the first table both are in (heals and damage: that table's rank column; buffs: the
// solver's score). One gem per line still: the newer rung steps aside. The compare uses the same
// rule, so a saved upgraded rung that wins is counted current, not older. A rank that cannot be
// read (no figure, a percent stat) changes nothing; an observed rank I is base (`normalizeSpellRank`).
//
// Pure: no React, no Electron. Tests: tests/spellSetSuggest.test.mts.

import type { ClassAbbr } from './classCombo'
import type { LevelUnlockData, UnlockSpell } from './levelUnlocks'
import {
  bestSpellsAt,
  columnValue,
  defaultSorts,
  TAB_LABEL,
  TAB_ORDER,
  TAB_RANK_COLUMN,
  type BestSpellTab,
  type BestSpellsTable
} from './bestSpells'
import { COMBAT_TABLES, combatSet } from './spellCombatSet'
import { DEFAULT_STAT_WEIGHTS, buildLoadout, loadoutCandidates, type LoadoutCandidate } from './spellLoadout'
import { spellLineReference, type LineRef, type LineRefPick } from './spellLineRef'
import { SPELL_SET_GEMS, spellSetRows, type SpellSetFiles } from './spellSetsFile'
import { foldSpellsByName } from './spellFold'
import { spellStatText, type SpellStatGrant } from './spellStats'
import type { StackSpellView } from './spellStack'
import { normalizeObservedRanks, observedRankRow, type ObservedSpellRanksSnap } from './spellRanks'
import type { SpellSetsSnap } from './spellSets'
import { romanRank, spellLineKey } from './spellLines'
import { normalizeSpellRank } from './spellScale'

/** The kinds a set can be suggested for, in chip order. */
export type SuggestKind = 'buff' | 'heal' | 'damage'

export const SUGGEST_KINDS: readonly { kind: SuggestKind; label: string }[] = [
  { kind: 'buff', label: 'Buffs' },
  { kind: 'heal', label: 'Heals' },
  { kind: 'damage', label: 'Damage' }
]

/** One gem of the suggestion. */
export interface SuggestedGem {
  name: string
  iconId?: number
  /** The lowest level a class you play gains it at. */
  level: number
  /** The shipped ladder's name for its line; absent for a one-off. */
  line?: string
  classes: readonly ClassAbbr[]
  /**
   * Whether the log or the character's saved sets show the player has it (`knownSpells`). Absent
   * when the app knows nothing of the player's spells: then nothing is flagged.
   */
  seen?: boolean
  /** The rank the log saw it at, when that is above base and its value was read there. */
  rank?: number
  /** Why it is here, in a few words: the stats a buff gives, or the table a spell tops. */
  why: string
}

export interface SuggestedSet {
  kind: SuggestKind
  label: string
  /** Best first, at most `gemCount`. */
  gems: SuggestedGem[]
  gemCount: number
  /** How many more the ranking had past the gem count. */
  more: number
  /** How many gems were not seen among the player's spells; absent when none are known. */
  unseen?: number
}

export interface SuggestQuery {
  kind: SuggestKind
  /** Gems in a set. Default `SPELL_SET_GEMS` (14). */
  gems?: number
  /** The client's stacking rows for the buffs, when the player's own spell file has answered. */
  views?: ReadonlyMap<string, StackSpellView>
  /** The server's level cap, passed to the Lines reference. */
  cap?: number
  /** The spells the player is known to have (`knownSpells`); null or absent when none are known. */
  known?: KnownSpells | null
  /** The ranks the log has seen (`useObservedSpellRanks`); null or absent reads every spell at base. */
  ranks?: ObservedSpellRanksSnap | null
}

// =================================================================================================
// THE SPELLS THE PLAYER IS KNOWN TO HAVE (owner's review, 2026-11-29)
// =================================================================================================
//
// The app reads no spellbook: `/outputfile spellbook` has no verified sample yet
// (`outputs/kinds.ts`). What it does have is evidence that a spell is in the book: the log saw it
// memorized or in a set (`spellSets` module), the log saw it cast at a rank (`spellRanks`), or the
// character's own saved sets in the game folder hold it (a gem can only hold a scribed spell). So a
// suggested spell is MARKED, never dropped or reordered: "not seen" means no evidence, which for a
// spell never memorized since the log began is not proof it is missing.

/** The evidence, as name sets: names case folded, and the rank map's line keys. */
export interface KnownSpells {
  names: ReadonlySet<string>
  lineKeys: ReadonlySet<string>
}

export interface KnownSources {
  /** The log's memorized gems and the spells of its sets. */
  log?: SpellSetsSnap
  ranks?: ObservedSpellRanksSnap | null
  /** The game folder's saved sets; only the player's own character's files count. */
  files?: SpellSetFiles | null
  me?: string
}

/** The log's memorized gems and the spells of every set it has seen. */
function loggedSpells(log: SpellSetsSnap | undefined): string[] {
  if (log === undefined) return []
  return [...log.memorized, ...Object.values(log.sets).flatMap((d) => d.spells)]
}

/** Every spell in the player's own character's saved sets; none when the character is unknown. */
function savedSpells(files: SpellSetFiles | null | undefined, me: string | undefined): string[] {
  if (files === null || files === undefined || me === undefined) return []
  const mine = files.files.filter((f) => f.character.toLowerCase() === me.toLowerCase())
  return mine.flatMap((f) => spellSetRows(f, files.names).flatMap((r) => r.spells))
}

/** What the app knows the player has, or null when it knows nothing (then nothing is flagged). */
export function knownSpells(src: KnownSources): KnownSpells | null {
  const names = new Set([...loggedSpells(src.log), ...savedSpells(src.files, src.me)].map((n) => n.toLowerCase()))
  const lineKeys = new Set(Object.keys(src.ranks ?? {}).map(spellLineKey))
  return names.size === 0 && lineKeys.size === 0 ? null : { names, lineKeys }
}

function isKnown(name: string, known: KnownSpells): boolean {
  return known.names.has(name.toLowerCase()) || known.lineKeys.has(spellLineKey(name))
}

/** Every spell the Lines tab lists at this level, by name, with its row. */
function listed(ref: LineRef): Map<string, LineRefPick> {
  return new Map(ref.groups.flatMap((g) => g.picks.map((p) => [p.name, p] as const)))
}

/** At most three of a buff's grants, in words, each once: "STR +20, AC +15, HP +100". */
function buffWhy(grants: readonly SpellStatGrant[]): string {
  return [...new Set(grants.map(spellStatText))].slice(0, 3).join(', ')
}

// ---- ranks the log has seen (the rule is in the header) -----------------------------------------

/** What every pick is read against: the Lines tab's rows, the ladder up from a hidden rung, the ranks. */
interface PickContext {
  rows: ReadonlyMap<string, LineRefPick>
  /** The nearest listed rung above a spell the Lines tab hides; undefined when none or no ranks. */
  up: (name: string) => LineRefPick | undefined
  /** Re-keyed by `normalizeObservedRanks`; null when the log has seen none. */
  ranks: ObservedSpellRanksSnap | null
}

function pickContext(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  opts: { cap?: number; ranks?: ObservedSpellRanksSnap | null }
): PickContext {
  const rows = listed(spellLineReference(spells, classes, level, { cap: opts.cap }))
  const raw = opts.ranks ?? null
  if (raw === null || Object.keys(raw).length === 0) return { rows, ranks: null, up: () => undefined }
  const forward = forwardEdges(foldSpellsByName(spells).filter((s) => s.outOfEra !== true))
  const folded = new Map([...rows].map(([n, p]) => [fold(n), p] as const))
  return { rows, ranks: normalizeObservedRanks(raw), up: (name) => newerListed(fold(name), forward, folded) }
}

/** The rank the log saw a spell's line at, folded: an observed I is base (0). */
function seenRank(ranks: ObservedSpellRanksSnap | null, name: string): number {
  return normalizeSpellRank(observedRankRow(ranks, name)?.rank)
}

/** "DD #1", or "DD #1, rank IV seen" when the value was read at a rank the log saw. */
function withRank(why: string, rank: number): string {
  return rank > 0 ? `${why}, rank ${romanRank(rank)} seen` : why
}

/** One spell's value in one table (or its buff score) and the rank it was read at. */
interface Valued {
  name: string
  value: number | null
  rank: number
}

/** The listed rung a hidden, upgraded rung competes with, and that rung's value; undefined when none. */
function rival(
  i: Valued,
  ctx: PickContext,
  values: ReadonlyMap<string, number | null>
): { newer: LineRefPick; bar: number } | undefined {
  if (i.rank <= 0 || i.value === null || ctx.rows.has(i.name)) return undefined
  const newer = ctx.up(i.name)
  const bar = newer === undefined ? null : (values.get(newer.name) ?? null)
  return newer === undefined || bar === null ? undefined : { newer, bar }
}

/**
 * Older rung -> the listed rung it beats, in one value domain: only a strictly higher value wins,
 * the best older rung per line. A newer rung compared here goes into `decided`, so a later table
 * does not reopen it (the first table both are in decides).
 */
function swapsIn(items: readonly Valued[], ctx: PickContext, decided: Set<string>): Map<string, LineRefPick> {
  const values = new Map(items.map((i) => [i.name, i.value] as const))
  const best = new Map<string, { older: string; value: number; newer: LineRefPick }>()
  const compared: string[] = []
  for (const i of items) {
    const r = rival(i, ctx, values)
    if (r === undefined || decided.has(r.newer.name) || i.value === null) continue
    compared.push(r.newer.name)
    const held = best.get(r.newer.name)
    if (i.value > r.bar && (held === undefined || i.value > held.value)) {
      best.set(r.newer.name, { older: i.name, value: i.value, newer: r.newer })
    }
  }
  for (const n of compared) decided.add(n)
  return new Map([...best.values()].map((b) => [b.older, b.newer] as const))
}

/** The swaps over the cast tables, in the order given; each table on its own rank column. */
function castSwaps(
  tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>,
  which: readonly BestSpellTab[],
  ctx: PickContext
): Map<string, LineRefPick> {
  const out = new Map<string, LineRefPick>()
  if (ctx.ranks === null) return out
  const decided = new Set<string>()
  for (const t of which) {
    const items = tabs[t].shown.filter((r) => r.onlyHits === undefined).map((r) => ({ name: r.name, value: columnValue(r, TAB_RANK_COLUMN[t]), rank: r.observedRank }))
    for (const [older, newer] of swapsIn(items, ctx, decided)) out.set(older, newer)
  }
  return out
}

/** The swaps over the buff candidates, on the solver's score (already read at each spell's rank). */
function buffSwaps(cands: readonly LoadoutCandidate[], ctx: PickContext): Map<string, LineRefPick> {
  if (ctx.ranks === null) return new Map()
  const items = cands.map((c) => ({ name: c.name, value: c.score, rank: seenRank(ctx.ranks, c.name) }))
  return swapsIn(items, ctx, new Set())
}

/** Listed and not beaten by an upgraded older rung, or that older rung itself. */
function admitter(rows: ReadonlyMap<string, LineRefPick>, swaps: ReadonlyMap<string, LineRefPick>): (name: string) => boolean {
  const beaten = new Set([...swaps.values()].map((p) => p.name))
  return (name) => swaps.has(name) || (rows.has(name) && !beaten.has(name))
}

/** A gem's line: its Lines tab row's, or for an upgraded older rung the newer rung's (one line). */
function lineOf(name: string, ctx: PickContext, swaps: ReadonlyMap<string, LineRefPick>): { line?: string } {
  const line = ctx.rows.get(name)?.line ?? swaps.get(name)?.line
  return line === undefined ? {} : { line }
}

function suggestBuffs(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext & { views?: ReadonlyMap<string, StackSpellView> }
): SuggestedGem[] {
  const tierOf = (name: string): number => seenRank(ctx.ranks, name)
  const read = (q: { tierOf?: (name: string) => number }): LoadoutCandidate[] =>
    loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level, views: ctx.views, ...q }).filter((c) => c.pet !== true)
  const all = read({ tierOf })
  // A rank is named only where it moved the value: a percent stat (haste) has no measured rate.
  const base = ctx.ranks === null ? null : new Map(read({}).map((c) => [c.name, c.score] as const))
  const swaps = buffSwaps(all, ctx)
  const admit = admitter(ctx.rows, swaps)
  const set = buildLoadout(all.filter((c) => admit(c.name)), { worn: level, cast: level })
  return set.keep.map((c) => {
    const rank = base !== null && base.get(c.name) !== c.score ? tierOf(c.name) : 0
    return {
      name: c.name,
      ...(c.iconId === undefined ? {} : { iconId: c.iconId }),
      level: Math.min(...c.at.map((p) => p.level)),
      ...lineOf(c.name, ctx, swaps),
      classes: c.at.map((p) => p.cls),
      ...(rank > 0 ? { rank } : {}),
      why: withRank(buffWhy(c.grants), rank)
    }
  })
}

/** The ranked tables less every row `admit` refuses or that hits one creature kind only (`onlyHits`). */
function onlyAdmitted(
  tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>,
  admit: (name: string) => boolean
): Record<BestSpellTab, { shown: BestSpellsTable['shown'] }> {
  const keep = (t: BestSpellTab): { shown: BestSpellsTable['shown'] } => ({
    shown: tabs[t].shown.filter((r) => admit(r.name) && r.onlyHits === undefined)
  })
  return { dd: keep('dd'), dot: keep('dot'), aoe: keep('aoe'), heal: keep('heal'), hot: keep('hot') }
}

/** `bestSpellsAt` for the classes, every row read at the rank the log saw (base without one). */
function rankedTables(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ranks: ObservedSpellRanksSnap | null
): Readonly<Record<BestSpellTab, BestSpellsTable>> {
  const combo = { resolved: [...classes], candidates: [], ambiguous: false }
  // `bestSpellsAt` reads `spells` alone.
  return bestSpellsAt({ spells: [...spells], skills: {} }, combo, level, { sorts: defaultSorts(), observed: ranks }).tabs
}

function suggestCasts(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext & { which: readonly BestSpellTab[] }
): SuggestedGem[] {
  const tabs = rankedTables(spells, classes, level, ctx.ranks)
  const swaps = castSwaps(tabs, ctx.which, ctx)
  // Every row the ranking has, so `more` can say how many did not fit.
  const set = combatSet(onlyAdmitted(tabs, admitter(ctx.rows, swaps)), Number.MAX_SAFE_INTEGER, ctx.which)
  return set.picks.map((p) => ({
    name: p.name,
    ...(p.iconId === undefined ? {} : { iconId: p.iconId }),
    level: p.gainedAt,
    ...lineOf(p.name, ctx, swaps),
    classes: p.classes,
    ...(p.rank > 0 ? { rank: p.rank } : {}),
    why: withRank(`${TAB_LABEL[p.tab]} #${String(p.place)}`, p.rank)
  }))
}

/** The older rungs (case folded) whose seen rank makes them worth more than the newer listed rung. */
function rankedKeepers(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext
): Map<string, LineRefPick> {
  if (ctx.ranks === null) return new Map()
  const casts = castSwaps(rankedTables(spells, classes, level, ctx.ranks), TAB_ORDER, ctx)
  const tierOf = (name: string): number => seenRank(ctx.ranks, name)
  const buffs = buffSwaps(
    loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level, tierOf }).filter((c) => c.pet !== true),
    ctx
  )
  return new Map([...casts, ...buffs].map(([name, newer]) => [fold(name), newer] as const))
}

/**
 * The suggested set of one kind for the classes and level: best first, trimmed to the gem count.
 * Empty with no classes. Read only: a list to memorize by hand.
 */
export function suggestSpellSet(
  data: LevelUnlockData,
  classes: readonly ClassAbbr[],
  level: number,
  query: SuggestQuery
): SuggestedSet {
  const { kind } = query
  const gemCount = query.gems ?? SPELL_SET_GEMS
  const label = SUGGEST_KINDS.find((k) => k.kind === kind)?.label ?? kind
  if (classes.length === 0) return { kind, label, gems: [], gemCount, more: 0 }
  const ctx = pickContext(data.spells, classes, level, { cap: query.cap, ranks: query.ranks })
  const all =
    kind === 'buff'
      ? suggestBuffs(data.spells, classes, level, { ...ctx, views: query.views })
      : suggestCasts(data.spells, classes, level, { ...ctx, which: kind === 'heal' ? COMBAT_TABLES.heals : COMBAT_TABLES.combat })
  const more = Math.max(0, all.length - gemCount)
  const { known } = query
  if (known === undefined || known === null) return { kind, label, gems: all.slice(0, gemCount), gemCount, more }
  const gems = all.slice(0, gemCount).map((g) => ({ ...g, seen: isKnown(g.name, known) }))
  return { kind, label, gems, gemCount, more, unseen: gems.filter((g) => !g.seen).length }
}

/** The suggestion as text to paste or keep beside the game: one gem a line, in gem order. */
export function suggestedSetText(set: SuggestedSet, classes: readonly ClassAbbr[], level: number): string {
  const head = `Suggested ${set.label.toLowerCase()} set, ${classes.join(' / ')} level ${String(level)}`
  const lines = set.gems.map(
    (g, i) =>
      `${String(i + 1)}. ${g.name} (L${String(g.level)})${g.line === undefined ? '' : ` - ${g.line}`}` +
      (g.seen === false ? ' (not seen in your spellbook)' : '')
  )
  return [head, ...lines].join('\n')
}

// =================================================================================================
// COMPARE A SAVED SET
// =================================================================================================

/** One saved gem that a newer rung of its line replaces at this level. */
export interface OlderGem {
  have: string
  newest: string
  newestLevel: number
  line?: string
}

/** One saved gem kept although a newer rung exists: the rank the log saw makes it worth more. */
export interface RankedGem {
  have: string
  rank: number
  /** The newer rung it beats at that rank. */
  over: string
}

/** What a saved set holds against the Lines tab. */
export interface SavedSetCompare {
  older: OlderGem[]
  /** Saved gems that are already the newest rung of their line here, or `kept`. */
  current: number
  /** Older rungs the log saw upgraded that beat the newer rung (the header's rule); in `current`. */
  kept: RankedGem[]
}

/** Names are matched case folded: the game's spell file and the wiki do not always agree on case. */
const fold = (name: string): string => name.toLowerCase()

/** name -> the spells that replace it (any class): the ladder read forward, case folded. */
function forwardEdges(spells: readonly UnlockSpell[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const s of spells) {
    for (const r of s.replaces ?? []) out.set(fold(r.name), [...(out.get(fold(r.name)) ?? []), fold(s.name)])
  }
  return out
}

/** The nearest rung above `name` on its ladder that the Lines tab lists, or undefined. Folded keys. */
function newerListed(
  name: string,
  forward: ReadonlyMap<string, readonly string[]>,
  rows: ReadonlyMap<string, LineRefPick>
): LineRefPick | undefined {
  const seen = new Set([name])
  let wave = [name]
  while (wave.length > 0) {
    const next: string[] = []
    for (const n of wave) next.push(...(forward.get(n) ?? []).filter((m) => !seen.has(m)))
    for (const m of next) seen.add(m)
    const hit = next.map((m) => rows.get(m)).find((p) => p !== undefined)
    if (hit !== undefined) return hit
    wave = next
  }
  return undefined
}

/**
 * Which of a saved set's spells are older rungs than the newest you can memorize at this level,
 * each with the rung that replaces it. A spell no ladder places, or one not yours, is not counted.
 * With `ranks`, an older rung the log saw upgraded that beats its newer rung is kept, not older.
 */
export function compareSavedSet(
  saved: readonly string[],
  spells: readonly UnlockSpell[],
  at: { classes: readonly ClassAbbr[]; level: number; cap?: number; ranks?: ObservedSpellRanksSnap | null }
): SavedSetCompare {
  const { classes, level, cap } = at
  const ctx = pickContext(spells, classes, level, { cap, ranks: at.ranks })
  const rows = new Map([...ctx.rows].map(([name, p]) => [fold(name), p] as const))
  const forward = forwardEdges(foldSpellsByName(spells).filter((s) => s.outOfEra !== true))
  const keepers = rankedKeepers(spells, classes, level, ctx)
  const older: OlderGem[] = []
  const kept: RankedGem[] = []
  let current = 0
  for (const have of saved) {
    if (rows.has(fold(have))) {
      current++
      continue
    }
    const over = keepers.get(fold(have))
    if (over !== undefined) {
      current++
      kept.push({ have, rank: seenRank(ctx.ranks, have), over: over.name })
      continue
    }
    const newer = newerListed(fold(have), forward, rows)
    if (newer === undefined) continue
    older.push({
      have,
      newest: newer.name,
      newestLevel: newer.gainedAt,
      ...(newer.line === undefined ? {} : { line: newer.line })
    })
  }
  return { older, current, kept }
}

/** One saved set to pick for the compare: its label and its spells by name. */
export interface SavedSetChoice {
  key: string
  label: string
  spells: string[]
}

/**
 * Every saved set across the character files, the player's own character's first, for the
 * compare picker. Labels carry the character when more than one file has sets.
 */
export function savedSetChoices(reply: SpellSetFiles | null, me?: string): SavedSetChoice[] {
  if (reply === null) return []
  const mine = (c: string): number => (c.toLowerCase() === me?.toLowerCase() ? 0 : 1)
  const files = [...reply.files].sort((a, b) => mine(a.character) - mine(b.character))
  const many = files.length > 1
  return files.flatMap((f) =>
    spellSetRows(f, reply.names).map((r) => ({
      key: `${f.file}|${String(r.slot)}`,
      label: many ? `${f.character} (loadout ${String(f.loadout)}): ${r.name}` : r.name,
      spells: r.spells
    }))
  )
}

/**
 * The names the buff suggestion asks the player's spell file about for exact stacking verdicts
 * (`useLoadoutViews`): each candidate's own name, or its recourse's (`stackAs`).
 */
export function suggestStackNames(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): string[] {
  if (classes.length === 0) return []
  return loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level }).map((c) => c.stackAs ?? c.name)
}
