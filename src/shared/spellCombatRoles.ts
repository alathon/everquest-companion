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
//   1. DAMAGE ROUND 1 - the best of each damage table (DD, DoT, AE), `combatSet`'s own first round.
//   2. THE ROLES, in this order, one gem each: slow, malo, cripple, dispel, cure, haste, regen,
//      heal, pet. A role the classes cannot cast at the level is skipped.
//   3. DAMAGE ROUNDS 2 AND ON - the rest of `combatSet`'s breadth-first picks, as before.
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
// The Loadout tab's combat set (`spellCombatSet.ts`) is not touched: this file only orders gems the
// suggested set adds after it. Pure: no React, no Electron. Tests: tests/spellCombatRoles.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import type { LineRefPick } from './spellLineRef'
import type { SpellStatGrant, SpellStatKey } from './spellStats'
import { foldSpellsByName } from './spellFold'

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

/** A heal over time this long or longer is a regen, the gem a fight keeps up (the regen rule's minute). */
const REGEN_MIN_MS = 60_000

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
  if (cat === 'hot' && (s.durationMs ?? 0) >= REGEN_MIN_MS) return { role: 'regen', worth: tableWorth(tables.hot, s.name, pick.gainedAt) }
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

/**
 * The combat set's gem order (the block at the top): damage round 1, the role gems, the later damage
 * rounds, the other cures. `place` is the damage pick's place in its table (`CombatPick.place`).
 */
export function combatGemOrder<T>(damage: readonly { gem: T; place: number }[], roles: { first: readonly T[]; later: readonly T[] }): T[] {
  const round1 = damage.filter((d) => d.place === 1).map((d) => d.gem)
  const rest = damage.filter((d) => d.place !== 1).map((d) => d.gem)
  return [...round1, ...roles.first, ...rest, ...roles.later]
}
