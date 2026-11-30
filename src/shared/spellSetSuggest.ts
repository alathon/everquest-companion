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
// Pure: no React, no Electron. Tests: tests/spellSetSuggest.test.mts.

import type { ClassAbbr } from './classCombo'
import type { LevelUnlockData, UnlockSpell } from './levelUnlocks'
import { bestSpellsAt, defaultSorts, TAB_LABEL, type BestSpellTab, type BestSpellsTable } from './bestSpells'
import { COMBAT_TABLES, combatSet } from './spellCombatSet'
import { DEFAULT_STAT_WEIGHTS, buildLoadout, loadoutCandidates } from './spellLoadout'
import { spellLineReference, type LineRef, type LineRefPick } from './spellLineRef'
import { SPELL_SET_GEMS, spellSetRows, type SpellSetFiles } from './spellSetsFile'
import { foldSpellsByName } from './spellFold'
import { spellStatText, type SpellStatGrant } from './spellStats'
import type { StackSpellView } from './spellStack'
import type { ObservedSpellRanksSnap } from './spellRanks'
import type { SpellSetsSnap } from './spellSets'
import { spellLineKey } from './spellLines'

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

function suggestBuffs(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: { rows: ReadonlyMap<string, LineRefPick>; views?: ReadonlyMap<string, StackSpellView> }
): SuggestedGem[] {
  const pool = loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level, views: ctx.views }).filter(
    (c) => c.pet !== true && ctx.rows.has(c.name)
  )
  const set = buildLoadout(pool, { worn: level, cast: level })
  return set.keep.map((c) => {
    const row = ctx.rows.get(c.name)
    return {
      name: c.name,
      ...(c.iconId === undefined ? {} : { iconId: c.iconId }),
      level: Math.min(...c.at.map((p) => p.level)),
      ...(row?.line === undefined ? {} : { line: row.line }),
      classes: c.at.map((p) => p.cls),
      why: buffWhy(c.grants)
    }
  })
}

/**
 * The ranked tables with every row the Lines tab does not list taken out, and every row that lands
 * on one kind of creature only (`BestSpellRow.onlyHits`: Banish Undead, Turning of the Unnatural):
 * a set to memorize is for whatever you fight, so an undead-only nuke never takes a gem from it.
 */
function onlyListed(
  tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>,
  rows: ReadonlyMap<string, LineRefPick>
): Record<BestSpellTab, { shown: BestSpellsTable['shown'] }> {
  const keep = (t: BestSpellTab): { shown: BestSpellsTable['shown'] } => ({
    shown: tabs[t].shown.filter((r) => rows.has(r.name) && r.onlyHits === undefined)
  })
  return { dd: keep('dd'), dot: keep('dot'), aoe: keep('aoe'), heal: keep('heal'), hot: keep('hot') }
}

function suggestCasts(
  data: LevelUnlockData,
  classes: readonly ClassAbbr[],
  level: number,
  ctx: { rows: ReadonlyMap<string, LineRefPick>; which: readonly BestSpellTab[] }
): SuggestedGem[] {
  const combo = { resolved: [...classes], candidates: [], ambiguous: false }
  const ranked = bestSpellsAt(data, combo, level, { sorts: defaultSorts() })
  // Every row the ranking has, so `more` can say how many did not fit.
  const set = combatSet(onlyListed(ranked.tabs, ctx.rows), Number.MAX_SAFE_INTEGER, ctx.which)
  return set.picks.map((p) => {
    const row = ctx.rows.get(p.name)
    return {
      name: p.name,
      ...(p.iconId === undefined ? {} : { iconId: p.iconId }),
      level: p.gainedAt,
      ...(row?.line === undefined ? {} : { line: row.line }),
      classes: p.classes,
      why: `${TAB_LABEL[p.tab]} #${String(p.place)}`
    }
  })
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
  const rows = listed(spellLineReference(data.spells, classes, level, { cap: query.cap }))
  const all =
    kind === 'buff'
      ? suggestBuffs(data.spells, classes, level, { rows, views: query.views })
      : suggestCasts(data, classes, level, { rows, which: kind === 'heal' ? COMBAT_TABLES.heals : COMBAT_TABLES.combat })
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

/** What a saved set holds against the Lines tab. */
export interface SavedSetCompare {
  older: OlderGem[]
  /** Saved gems that are already the newest rung of their line here. */
  current: number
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
 */
export function compareSavedSet(
  saved: readonly string[],
  spells: readonly UnlockSpell[],
  at: { classes: readonly ClassAbbr[]; level: number; cap?: number }
): SavedSetCompare {
  const { classes, level, cap } = at
  const ref = spellLineReference(spells, classes, level, { cap })
  const rows = new Map([...listed(ref)].map(([name, p]) => [fold(name), p] as const))
  const forward = forwardEdges(foldSpellsByName(spells).filter((s) => s.outOfEra !== true))
  const older: OlderGem[] = []
  let current = 0
  for (const have of saved) {
    if (rows.has(fold(have))) {
      current++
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
  return { older, current }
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
