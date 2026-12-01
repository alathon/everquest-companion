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
//   COMBAT    and over DD, DoT and AE: the best of each table before any second pick. Combat's first
//             damage round holds the best DoT of each kind (poison, disease, curse ...), then the
//             other jobs a fight needs (slow, malo, cripple, dispel, cure, haste, regen, heal, pet;
//             `spellCombatRoles.ts` holds the rule).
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
// `tierOf` for buffs (`spellScale.ts` holds the arithmetic). The newest rung always takes its line's
// gem (owner, 2026-11-30); an older rung that beats it at its seen rank is an upgrade hint on that
// gem (spellSetRankHints.ts holds the rule). A rank that cannot be read (no figure, a percent stat)
// changes nothing; an observed rank I is base (`normalizeSpellRank`).
//
// UNDEAD (owner, 2026-11-30: "Maybe a checkbox for undead since someone could go to unrest and then
// lower guk right?"). A spell that lands on one kind of creature only (`onlyHits`) is left out by
// default. With `undead`, the undead-only rows come back and compete on their figures like any
// other row (the tables' "after every general row" order is undone for them); other kinds stay out.
//
// Pure: no React, no Electron. Tests: tests/spellSetSuggest.test.mts.

import type { ClassAbbr } from './classCombo'
import type { LevelUnlockData, UnlockSpell } from './levelUnlocks'
import {
  bestSpellsAt,
  defaultSorts,
  sortBestSpells,
  TAB_LABEL,
  TAB_ORDER,
  type BestSpellTab,
  type BestSpellsTable
} from './bestSpells'
import { COMBAT_TABLES, combatSet } from './spellCombatSet'
import { combatGemOrder, combatRoles, dotKind, type RoleGem } from './spellCombatRoles'
import { DEFAULT_STAT_WEIGHTS, buildLoadout, loadoutCandidates, type LoadoutCandidate } from './spellLoadout'
import { SPELL_SET_GEMS, spellSetRows, type SpellSetFiles } from './spellSetsFile'
import { loadoutTag } from './spellSetLoadoutClasses'
import { foldSpellsByName } from './spellFold'
import { spellStatText, type SpellStatGrant } from './spellStats'
import type { StackSpellView } from './spellStack'
import type { SeenConflicts } from './buffConflictsSeen'
import type { ObservedSpellRanksSnap } from './spellRanks'
import type { SpellSetsSnap } from './spellSets'
import { romanRank, spellLineKey } from './spellLines'
import {
  buffBeats,
  castBeats,
  fold,
  forwardEdges,
  hintsByNewer,
  newerListed,
  pickContext,
  seenRank,
  withRank,
  type PickContext,
  type UpgradeHint
} from './spellSetRankHints'

export { upgradeHintText, type UpgradeHint } from './spellSetRankHints'

/**
 * The kinds a set can be suggested for, in chip order. `damage` is the Combat set (owner,
 * 2026-11-30: "Damage is really combat mode"): the id stays, as the overlay's stored pick and the
 * chips' test ids read it; every word a player sees says Combat.
 */
export type SuggestKind = 'buff' | 'heal' | 'damage'

export const SUGGEST_KINDS: readonly { kind: SuggestKind; label: string }[] = [
  { kind: 'buff', label: 'Buffs' },
  { kind: 'heal', label: 'Heals' },
  { kind: 'damage', label: 'Combat' }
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
  /** An older rung of its line the log saw at a rank where it is worth more: upgrade this one. */
  upgrade?: UpgradeHint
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
  /** The Undead box: undead-only spells compete for damage gems. Default off. */
  undead?: boolean
  /** The player's own conflict map (buffConflictsSeen.ts): pairs the logs show blocking. */
  seen?: SeenConflicts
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

/** At most three of a buff's grants, in words, each once: "STR +20, AC +15, HP +100". */
function buffWhy(grants: readonly SpellStatGrant[]): string {
  return [...new Set(grants.map(spellStatText))].slice(0, 3).join(', ')
}

// ---- the picks (ranks and the Undead box: the header) ------------------------------------------

/** A gem's line: its Lines tab row's. */
function lineOf(name: string, ctx: PickContext): { line?: string } {
  const line = ctx.rows.get(name)?.line
  return line === undefined ? {} : { line }
}

/** The hint for a gem, spread in only when an older rung beats it. */
function hintOf(name: string, hints: ReadonlyMap<string, UpgradeHint>): { upgrade?: UpgradeHint } {
  const upgrade = hints.get(name)
  return upgrade === undefined ? {} : { upgrade }
}

function suggestBuffs(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext & { views?: ReadonlyMap<string, StackSpellView>; seen?: SeenConflicts }
): SuggestedGem[] {
  const tierOf = (name: string): number => seenRank(ctx.ranks, name)
  const read = (q: { tierOf?: (name: string) => number }): LoadoutCandidate[] =>
    loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level, views: ctx.views, ...q }).filter((c) => c.pet !== true)
  const all = read({ tierOf })
  // A rank is named only where it moved the value: a percent stat (haste) has no measured rate.
  const base = ctx.ranks === null ? null : new Map(read({}).map((c) => [c.name, c.score] as const))
  const hints = hintsByNewer(buffBeats(all, ctx))
  // A situational buff (invis, levitate, vision, breath) never takes a gem (spellLineRef.ts isUtilityBuff).
  const set = buildLoadout(all.filter((c) => ctx.rows.has(c.name) && ctx.rows.get(c.name)?.utility !== true), { worn: level, cast: level, seen: ctx.seen })
  return set.keep.map((c) => {
    const rank = base !== null && base.get(c.name) !== c.score ? tierOf(c.name) : 0
    return {
      name: c.name,
      ...(c.iconId === undefined ? {} : { iconId: c.iconId }),
      level: Math.min(...c.at.map((p) => p.level)),
      ...lineOf(c.name, ctx),
      classes: c.at.map((p) => p.cls),
      ...(rank > 0 ? { rank } : {}),
      ...hintOf(c.name, hints),
      why: withRank(buffWhy(c.grants), rank)
    }
  })
}

/** Which one-kind-of-creature rows count: none, or with the Undead box the undead-only ones. */
function admitOnly(undead: boolean): (onlyHits: string | undefined) => boolean {
  return (onlyHits) => onlyHits === undefined || (undead && onlyHits === 'undead')
}

/** `bestSpellsAt` for the classes, every row read at the rank the log saw (base without one). */
function rankedTables(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  opts: { ranks: ObservedSpellRanksSnap | null; undead: boolean }
): Readonly<Record<BestSpellTab, BestSpellsTable>> {
  const combo = { resolved: [...classes], candidates: [], ambiguous: false }
  const sorts = defaultSorts()
  // `bestSpellsAt` reads `spells` alone.
  const tabs = bestSpellsAt({ spells: [...spells], skills: {} }, combo, level, { sorts, observed: opts.ranks }).tabs
  if (!opts.undead) return tabs
  // The Undead box: an undead-only row competes on its figure, not after every general row.
  const even = (t: BestSpellTab): BestSpellsTable => ({
    ...tabs[t],
    shown: sortBestSpells(
      tabs[t].shown.map((r) => ({ ...r, onlyHits: undefined, row: r })),
      sorts[t]
    ).map((x) => x.row)
  })
  return { dd: even('dd'), dot: even('dot'), aoe: even('aoe'), heal: even('heal'), hot: even('hot') }
}

/** The ranked tables less every row the Lines tab does not list, and the one-kind rows `only` refuses. */
function onlyListed(
  tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>,
  ctx: PickContext,
  only: (onlyHits: string | undefined) => boolean
): Record<BestSpellTab, { shown: BestSpellsTable['shown'] }> {
  const keep = (t: BestSpellTab): { shown: BestSpellsTable['shown'] } => ({
    shown: tabs[t].shown.filter((r) => ctx.rows.has(r.name) && only(r.onlyHits))
  })
  return { dd: keep('dd'), dot: keep('dot'), aoe: keep('aoe'), heal: keep('heal'), hot: keep('hot') }
}

function suggestCasts(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext & { which: readonly BestSpellTab[]; undead: boolean; roles: boolean; gems: number }
): SuggestedGem[] {
  const tabs = rankedTables(spells, classes, level, ctx)
  const only = admitOnly(ctx.undead)
  const hints = hintsByNewer(castBeats(tabs, ctx.which, ctx, only))
  const oneKind = new Set(TAB_ORDER.flatMap((t) => tabs[t].shown.filter((r) => r.onlyHits !== undefined).map((r) => r.name)))
  // Every row the ranking has, so `more` can say how many did not fit.
  const set = combatSet(onlyListed(tabs, ctx, only), Number.MAX_SAFE_INTEGER, ctx.which)
  // A DoT's kind (poison, disease, curse ...): round 1 holds the best of each (spellCombatRoles.ts).
  const byName = new Map(foldSpellsByName(spells).map((s) => [s.name, s] as const))
  const kinds = set.picks.map((p) => (p.tab === 'dot' ? dotKind(byName.get(p.name)) : undefined))
  const gems = set.picks.map((p, i) => ({
    name: p.name,
    ...(p.iconId === undefined ? {} : { iconId: p.iconId }),
    level: p.gainedAt,
    ...lineOf(p.name, ctx),
    classes: p.classes,
    ...(p.rank > 0 ? { rank: p.rank } : {}),
    ...hintOf(p.name, hints),
    why: withRank(
      `${TAB_LABEL[p.tab]} #${String(p.place)}${kinds[i] === undefined ? '' : `, ${kinds[i]}`}${oneKind.has(p.name) ? ', undead only' : ''}`,
      p.rank
    )
  }))
  if (!ctx.roles) return gems
  // Combat: the other jobs a fight needs, after the first damage round (spellCombatRoles.ts).
  const names = (t: BestSpellTab): string[] => tabs[t].shown.map((r) => r.name)
  const roles = combatRoles(spells, ctx.rows, { heal: names('heal'), hot: names('hot') }, new Set(gems.map((g) => g.name)))
  const strip = ({ role: _role, ...g }: RoleGem): SuggestedGem => g
  const placed = set.picks.map((p, i) => ({ gem: gems[i], tab: p.tab, place: p.place, ...(kinds[i] === undefined ? {} : { kind: kinds[i] }) }))
  return combatGemOrder(placed, { first: roles.first.map(strip), later: roles.later.map(strip) }, ctx.gems)
}

/** Older rung (case folded) -> its hint against the newer listed rung, for each one the log saw beat it. */
function rankedBeats(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext
): Map<string, UpgradeHint> {
  if (ctx.ranks === null) return new Map()
  const tabs = rankedTables(spells, classes, level, { ranks: ctx.ranks, undead: false })
  const casts = castBeats(tabs, TAB_ORDER, ctx, admitOnly(false))
  const tierOf = (name: string): number => seenRank(ctx.ranks, name)
  const cands = loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level, tierOf }).filter((c) => c.pet !== true)
  const out = new Map<string, UpgradeHint>()
  for (const b of [...casts, ...buffBeats(cands, ctx)]) {
    if (!out.has(fold(b.older))) out.set(fold(b.older), { older: b.older, rank: b.rank, side: b.side })
  }
  return out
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
      ? suggestBuffs(data.spells, classes, level, { ...ctx, views: query.views, seen: query.seen })
      : suggestCasts(data.spells, classes, level, {
          ...ctx,
          which: kind === 'heal' ? COMBAT_TABLES.heals : COMBAT_TABLES.combat,
          undead: query.undead === true,
          roles: kind === 'damage',
          gems: gemCount
        })
  const more = Math.max(0, all.length - gemCount)
  const { known } = query
  if (known === undefined || known === null) return { kind, label, gems: all.slice(0, gemCount), gemCount, more }
  const gems = all.slice(0, gemCount).map((g) => ({ ...g, seen: isKnown(g.name, known) }))
  return { kind, label, gems, gemCount, more, unseen: gems.filter((g) => !g.seen).length }
}

/** "Frost Shock (rank IV)", or the bare name when no rank above base was seen or ranks are hidden. */
export function gemLabel(g: { name: string; rank?: number }, showRank = true): string {
  return showRank && g.rank !== undefined && g.rank > 0 ? `${g.name} (rank ${romanRank(g.rank)})` : g.name
}

/**
 * The suggestion as text to paste or keep beside the game: one gem a line, in gem order. The seen
 * rank follows a name unless `showRanks` is false (owner, 2026-11-30: "give them a setting or toggle
 * to hide it"; the setting is shared with the overlay, spellSetOverlay.ts).
 */
export function suggestedSetText(set: SuggestedSet, classes: readonly ClassAbbr[], level: number, showRanks = true): string {
  const head = `Suggested ${set.label.toLowerCase()} set, ${classes.join(' / ')} level ${String(level)}`
  const lines = set.gems.map(
    (g, i) =>
      `${String(i + 1)}. ${gemLabel(g, showRanks)} (L${String(g.level)})${g.line === undefined ? '' : ` - ${g.line}`}` +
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
  /** The log saw `have` at a rank where it is worth more than `newest`: upgrade `newest`. */
  upgrade?: UpgradeHint
}

/** What a saved set holds against the Lines tab. */
export interface SavedSetCompare {
  older: OlderGem[]
  /** Saved gems that are already the newest rung of their line here. */
  current: number
}

/**
 * Which of a saved set's spells are older rungs than the newest you can memorize at this level,
 * each with the rung that replaces it. A spell no ladder places, or one not yours, is not counted.
 * With `ranks`, an older rung the log saw at a rank where it beats its newer rung is still older
 * (the newer rung always wins, owner 2026-11-30), and carries the upgrade hint.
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
  const beats = rankedBeats(spells, classes, level, ctx)
  const older: OlderGem[] = []
  let current = 0
  for (const have of saved) {
    if (rows.has(fold(have))) {
      current++
      continue
    }
    const newer = newerListed(fold(have), forward, rows)
    if (newer === undefined) continue
    const upgrade = beats.get(fold(have))
    older.push({
      have,
      newest: newer.name,
      newestLevel: newer.gainedAt,
      ...(newer.line === undefined ? {} : { line: newer.line }),
      ...(upgrade === undefined ? {} : { upgrade: { ...upgrade, older: have } })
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
      label: many ? `${f.character} (${loadoutTag(f)}): ${r.name}` : r.name,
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
