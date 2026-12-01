// spellCombatRoles.ts - THE SUGGESTED COMBAT SET: DAMAGE, THEN EVERY OTHER JOB A FIGHT NEEDS (fork #13).
//
// The owner, reading his WAR/SHM/MNK sets against the suggested "Damage" set (2026-11-30): "Damage
// is really combat mode where I put direct damage, dots, aoe, debuff, dispell, cures, haste, regen,
// heals. But as a shamen I'm sort of mixed." His sets held nukes and DoTs plus a slow, a malo, a
// cripple, a dispel, a cure, haste, a regen, a heal and the pet; the suggestion stopped at 5 gems of
// damage. Requirements: docs/community/requirements/spell-sets.md. Plan:
// docs/community/plans/2026-11-29-spell-sets.md.
//
// THE GEM ORDER (owner, 2026-11-30: "You can't switch spell sets in combat."). So the set must hold
// everything a fight needs on its own, and a class with many damage spells must not crowd out the
// rest:
//
//   1. DAMAGE ROUND 1 - the best DD and the best AE (`combatSet`'s own first round), and the best
//      DoT OF EACH KIND the classes have at the level (owner, 2026-11-30: "for DOT's you want to put
//      all the highest ones you have from different lines, like i do (disease, poison, curse)").
//      A kind is one of poison, disease, curse, fire, cold, magic (`dotKind` below); one gem each,
//      the newest rung only (`combatSet`'s one-gem-per-line rule already chose the rows). The kinds
//      take only the gems the roles leave: a combo with five kinds keeps its heal and pet, and the
//      kinds whose best DoT ranks lower lead step 3 instead.
//   2. THE ROLES, in this order, one gem each: slow, malo, cripple, dispel, cure, haste, regen,
//      heal, pet. A role the classes cannot cast at the level is skipped.
//   3. DAMAGE ROUNDS 2 AND ON - the rest of `combatSet`'s breadth-first picks, as before; a kind
//      round 1 had no room for leads them, and a second DoT of a placed kind waits its turn.
//   4. THE OTHER CURES - one cure gem sits in step 2 (poison first, then disease, then curse);
//      the other kinds come only after every damage pick.
//
// NOTHING NEW IS CLASSIFIED HERE. Only a spell the Lines tab lists is offered (the newest rung of
// its line for the classes at the level, `spellLineRef.ts`). The role reads what the catalog already
// states on that row: the classifier's category (`upgradeCategory`, the Utility pane's and the Lines
// tab's grouping) gates it, and the stat grants the buff solver reads (`spellStats.ts`) or the
// shipped ladder's line name (`spellLines.json`) name the job:
//
//   SLOW     a debuff that lowers HASTE                      best: the deepest slow
//   MALO     a debuff that lowers resists (SV_*)             best: the most resist taken
//   CRIPPLE  a debuff that lowers STR/STA/AGI/DEX/AC/ATTACK  best: the most taken (blinds left out)
//   DISPEL   a Cancel Magic / Dispel line                    best: the newest
//   CURE     a counter-removing (POISON/DISEASE/CURSE) spell best: poison, disease, curse; then most
//   HASTE    a HASTE grant on a non-pet target               best: the most haste
//   REGEN    a heal over time lasting a minute or more       best: the HoT table's order, else newest
//   HEAL     a direct heal                                   best: the heal table's order, else newest
//   PET      a pet summon (not a spell cast on the pet)      best: the newest
//
// THE DoT KIND (step 1) is read off the row the same way, first fact that answers:
//
//   1. the counter it lays on (`POISON_COUNTER` / `DISEASE_COUNTER` / `CURSE_COUNTER` grants): the
//      cure that removes it is the player's own word for it. Odium and Curse lay a curse counter and
//      are "curse" though the client checks them against magic.
//   2. the client's resist axis (`UnlockSpell.resist`), on a machine whose spell file was read.
//   3. a kind word in the shipped line name ("Fire DoT (Heat Blood line)", "Darkness (magic DoT +
//      snare)"). "curse" in a line name is not read: the Leach / Vampiric Curse line is magic.
//   Nothing answers: one shared unnamed kind, so a row with no stated kind takes at most one gem.
//
// The Loadout tab's combat set (`spellCombatSet.ts`) is not touched: this file only orders the
// gems it picked and adds the role gems after them. Pure: no React, no Electron.
// Tests: tests/spellCombatRoles.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import type { LineRefPick } from './spellLineRef'
import type { SpellStatGrant, SpellStatKey } from './spellStats'
import { foldSpellsByName } from './spellFold'
// The regen rule's minute is spellMetrics' (one copy); an unknown length lasts, as it does there.
import { regenLasts, ticksOf } from './spellMetrics'

export type CombatRole = 'slow' | 'malo' | 'cripple' | 'dispel' | 'cure' | 'haste' | 'regen' | 'heal' | 'pet'

/** The roles in gem order (step 2 above). */
export const COMBAT_ROLE_ORDER: readonly CombatRole[] = ['slow', 'malo', 'cripple', 'dispel', 'cure', 'haste', 'regen', 'heal', 'pet']

const ROLE_WORD: Readonly<Record<CombatRole, string>> = {
  slow: 'Slow',
  malo: 'Malo',
  cripple: 'Cripple',
  dispel: 'Dispel',
  cure: 'Cure',
  haste: 'Haste',
  regen: 'Regen',
  heal: 'Heal',
  pet: 'Pet'
}

/** The cure kinds in the order the one step-2 cure gem prefers them, with the gem's words. */
const CURES: readonly { key: SpellStatKey; why: string }[] = [
  { key: 'POISON_COUNTER', why: 'Cure poison' },
  { key: 'DISEASE_COUNTER', why: 'Cure disease' },
  { key: 'CURSE_COUNTER', why: 'Remove curse' }
]

const CRIPPLE_KEYS: ReadonlySet<SpellStatKey> = new Set(['STR', 'STA', 'AGI', 'DEX', 'AC', 'ATTACK'])

/** One role gem: the Lines tab row's facts and why it is here. */
export interface RoleGem {
  name: string
  iconId?: number
  level: number
  line?: string
  classes: readonly ClassAbbr[]
  role: CombatRole
  /** "Slow", "Cure poison", "Heal" ... */
  why: string
}

/** The role gems: one per role in role order (step 2), and the other cure kinds (step 4). */
export interface CombatRoles {
  first: RoleGem[]
  later: RoleGem[]
}

/** A candidate for a role: higher `worth` is better; `cure` orders the cure kinds. */
interface Candidate {
  gem: RoleGem
  worth: number
  cure: number
}

/** The total a grant list takes off the keys `pick` admits, as a positive number. */
function lowered(grants: readonly SpellStatGrant[] | undefined, pick: (k: SpellStatKey) => boolean): number {
  return (grants ?? []).filter((g) => g.amount < 0 && pick(g.key)).reduce((n, g) => n - g.amount, 0)
}

function raised(grants: readonly SpellStatGrant[] | undefined, key: SpellStatKey): number {
  return (grants ?? []).filter((g) => g.amount > 0 && g.key === key).reduce((n, g) => n + g.amount, 0)
}

/** A debuff's role and worth, or undefined for one no role names (a root, a blind, a curse DoT). */
function debuffRole(s: UnlockSpell): { role: CombatRole; worth: number } | undefined {
  const slow = lowered(s.grants, (k) => k === 'HASTE')
  if (slow > 0) return { role: 'slow', worth: slow }
  const malo = lowered(s.grants, (k) => k.startsWith('SV_'))
  if (malo > 0) return { role: 'malo', worth: malo }
  const cripple = lowered(s.grants, (k) => CRIPPLE_KEYS.has(k))
  if (cripple > 0 && !/blind/i.test(s.line ?? '')) return { role: 'cripple', worth: cripple }
  return undefined
}

/** Where a row sits in a ranked table, as a worth (first is highest); the newest rung without one. */
function tableWorth(order: readonly string[], name: string, level: number): number {
  const at = order.indexOf(name)
  return at < 0 ? level : 1_000_000 - at
}

interface RoleHit {
  role: CombatRole
  worth: number
  cure?: number
  why?: string
}

/** The heal and HoT tables' row names in their ranked order. */
interface Tables {
  heal: readonly string[]
  hot: readonly string[]
}

/** A heal, a regen or a pet summon by the classifier's category; undefined for any other category. */
function castRole(s: UnlockSpell, pick: LineRefPick, tables: Tables): RoleHit | undefined {
  const cat = pick.category
  if (cat === 'heal') return { role: 'heal', worth: tableWorth(tables.heal, s.name, pick.gainedAt) }
  if (cat === 'hot' && regenLasts(ticksOf(s.durationMs))) return { role: 'regen', worth: tableWorth(tables.hot, s.name, pick.gainedAt) }
  if (cat === 'pet' && s.targetType !== 'Pet') return { role: 'pet', worth: pick.gainedAt }
  return undefined
}

/** A cure or a haste on a beneficial row, or undefined. */
function helpRole(s: UnlockSpell): RoleHit | undefined {
  if (s.spellType === 'Detrimental') return undefined
  const cure = CURES.findIndex((c) => lowered(s.grants, (k) => k === c.key) > 0)
  if (cure >= 0) return { role: 'cure', worth: lowered(s.grants, (k) => k === CURES[cure].key), cure, why: CURES[cure].why }
  const haste = s.targetType === 'Pet' ? 0 : raised(s.grants, 'HASTE')
  return haste > 0 ? { role: 'haste', worth: haste } : undefined
}

/** The one role a listed row plays in a fight, with its worth, or undefined for none. */
function roleOf(s: UnlockSpell, pick: LineRefPick, tables: Tables): RoleHit | undefined {
  const cat = pick.category
  if (/cancel magic|dispel/i.test(pick.line ?? '') && cat !== 'nuke' && cat !== 'dot') return { role: 'dispel', worth: pick.gainedAt }
  if (cat === 'debuff') return debuffRole(s)
  if (cat === 'heal' || cat === 'hot' || cat === 'pet') return castRole(s, pick, tables)
  return helpRole(s)
}

function gemOf(pick: LineRefPick, r: RoleHit): RoleGem {
  return {
    name: pick.name,
    ...(pick.iconId === undefined ? {} : { iconId: pick.iconId }),
    level: pick.gainedAt,
    ...(pick.line === undefined ? {} : { line: pick.line }),
    classes: pick.classes,
    role: r.role,
    why: r.why ?? ROLE_WORD[r.role]
  }
}

/** Every listed row that plays a role, by role. */
function candidates(spells: readonly UnlockSpell[], rows: ReadonlyMap<string, LineRefPick>, tables: Tables, taken: ReadonlySet<string>): Map<CombatRole, Candidate[]> {
  const byName = new Map(foldSpellsByName(spells).map((s) => [s.name, s] as const))
  const cands = new Map<CombatRole, Candidate[]>()
  for (const [name, pick] of rows) {
    const s = byName.get(name)
    const r = s === undefined || taken.has(name) ? undefined : roleOf(s, pick, tables)
    if (r === undefined) continue
    cands.set(r.role, [...(cands.get(r.role) ?? []), { gem: gemOf(pick, r), worth: r.worth, cure: r.cure ?? 0 }])
  }
  return cands
}

/** The best of each cure kind past the first, in kind order (step 4). `ranked` is kind then worth. */
function otherCures(ranked: readonly Candidate[]): RoleGem[] {
  const kinds = new Set([ranked[0].cure])
  const out: RoleGem[] = []
  for (const c of ranked) {
    if (kinds.has(c.cure)) continue
    kinds.add(c.cure)
    out.push(c.gem)
  }
  return out
}

/**
 * The role gems for the Lines tab's rows: `taken` (the damage picks) are left out. `tables` are the
 * heal and HoT tables' row names in their ranked order, so a heal is chosen by the same figure the
 * Heals set uses.
 */
export function combatRoles(
  spells: readonly UnlockSpell[],
  rows: ReadonlyMap<string, LineRefPick>,
  tables: Tables,
  taken: ReadonlySet<string>
): CombatRoles {
  const cands = candidates(spells, rows, tables, taken)
  const first: RoleGem[] = []
  const later: RoleGem[] = []
  for (const role of COMBAT_ROLE_ORDER) {
    const ranked = [...(cands.get(role) ?? [])].sort((a, b) => a.cure - b.cure || b.worth - a.worth || a.gem.name.localeCompare(b.gem.name))
    if (ranked.length === 0) continue
    first.push(ranked[0].gem)
    if (role === 'cure') later.push(...otherCures(ranked))
  }
  return { first, later }
}

// ---- the DoT kinds (step 1) ----------------------------------------------------------------------

export type DotKind = 'poison' | 'disease' | 'curse' | 'fire' | 'cold' | 'magic'

const COUNTER_KIND: readonly { key: SpellStatKey; kind: DotKind }[] = [
  { key: 'POISON_COUNTER', kind: 'poison' },
  { key: 'DISEASE_COUNTER', kind: 'disease' },
  { key: 'CURSE_COUNTER', kind: 'curse' }
]

const LINE_KIND: readonly { word: RegExp; kind: DotKind }[] = [
  { word: /\bpoison/i, kind: 'poison' },
  { word: /\bdisease/i, kind: 'disease' },
  { word: /\bfire\b/i, kind: 'fire' },
  { word: /\b(cold|frost|ice)\b/i, kind: 'cold' },
  { word: /\bmagic\b/i, kind: 'magic' }
]

/** A DoT's kind (the block at the top): its counter, else the client's axis, else its line's word. */
export function dotKind(s: Pick<UnlockSpell, 'grants' | 'resist' | 'line'> | undefined): DotKind | undefined {
  if (s === undefined) return undefined
  const counters = COUNTER_KIND.map((c) => ({ kind: c.kind, n: raised(s.grants, c.key) })).filter((c) => c.n > 0)
  if (counters.length > 0) return counters.reduce((a, b) => (b.n > a.n ? b : a)).kind
  if (s.resist !== undefined) return s.resist
  return LINE_KIND.find((k) => k.word.test(s.line ?? ''))?.kind
}

/** One damage pick as the gem order reads it (`CombatPick`'s table and place, the DoT's kind). */
export interface DamageSlot<T> {
  gem: T
  tab: string
  /** Its place in its own table, 1 the best (`CombatPick.place`). */
  place: number
  /** For a DoT: its kind, absent when nothing states one. */
  kind?: DotKind
}

/** Round 1's tables in gem order: the nuke, the DoTs, the AE. */
const ROUND1_TAB_ORDER: readonly string[] = ['dd', 'dot', 'aoe']

/**
 * Which damage picks go in round 1: the best of each table but the DoT table, and the first DoT of
 * each kind, at most `dotRoom` of those (always the best DoT). `damage` is `combatSet`'s
 * breadth-first order, so a table's picks come best first. `kindFirst` marks every first-of-its-kind
 * DoT, placed in round 1 or not.
 */
function round1Marks<T>(damage: readonly DamageSlot<T>[], dotRoom: number): { first: boolean[]; kindFirst: boolean[] } {
  const kinds = new Set<DotKind | undefined>()
  const kindFirst = damage.map((d) => {
    if (d.tab !== 'dot' || kinds.has(d.kind)) return false
    kinds.add(d.kind)
    return true
  })
  let room = Math.max(1, dotRoom)
  const first = damage.map((d, i) => {
    if (d.tab !== 'dot') return d.place === 1
    if (!kindFirst[i] || room <= 0) return false
    room--
    return true
  })
  return { first, kindFirst }
}

/**
 * The combat set's gem order (the block at the top): damage round 1 (the best DD, the best DoT of
 * each kind, the best AE), the role gems, the later damage rounds, the other cures.
 *
 * THE ROLES STILL FIT (owner, 2026-11-30: "You can't switch spell sets in combat."). With `gems`
 * given, round 1 takes only the DoT kinds that leave room for every step-2 role gem; a kind that
 * does not fit leads the later rounds. So a combo with five DoT kinds keeps its heal and pet, and
 * the kinds it keeps are the ones whose best DoT ranks highest. Without `gems`, every kind is placed.
 */
export function combatGemOrder<T>(damage: readonly DamageSlot<T>[], roles: { first: readonly T[]; later: readonly T[] }, gems?: number): T[] {
  const others = damage.filter((d) => d.tab !== 'dot' && d.place === 1).length
  const { first, kindFirst } = round1Marks(damage, gems === undefined ? Number.MAX_SAFE_INTEGER : gems - others - roles.first.length)
  const tabAt = (d: DamageSlot<T>): number => {
    const at = ROUND1_TAB_ORDER.indexOf(d.tab)
    return at < 0 ? ROUND1_TAB_ORDER.length : at
  }
  const round1 = damage.filter((_, i) => first[i]).sort((a, b) => tabAt(a) - tabAt(b))
  const waiting = damage.filter((_, i) => !first[i] && kindFirst[i])
  const rest = damage.filter((_, i) => !first[i] && !kindFirst[i])
  return [...round1.map((d) => d.gem), ...roles.first, ...[...waiting, ...rest].map((d) => d.gem), ...roles.later]
}
