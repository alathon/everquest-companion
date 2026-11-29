// planner/namedVerdict.ts — is a mob named, and is it a rare spawn: two answers, kept apart.
//
// NAMED is the data's answer and nothing else (`isNamed`: the sole-dropper rule, then the name's
// shape). RARE is the player's own /con: the game prints "<mob> - a rare creature - <faction> --
// ... (Lvl: N)" (engine `parse/world.rs` `consider`; `gaps_cons.rs` keeps it per mob and zone).
//
// Owner, 2026-11-28: "named will also say Rare Creature in cons btw". Measured on the owner's logs
// (2026-08-12 to 2026-11-28, seven files, 11,901 cons, 2,773 mob and zone pairs; requirements row in
// gear-tab-improvements.md):
// - the marker is there from the first day and is steady: 3 of the 180 marked pairs had an unmarked
//   con, all in August;
// - it is on RARE SPAWNS, mostly `a`/`an` names the data calls common (A Spectral Handmaiden 6 of 6,
//   a froglok gaz squire, a ghoul sage, a thunder spirit princess): 45 pairs neither rule flags;
// - it is NEVER on a boss, a raid mob or a city or quest NPC: Lord Nagafen (9 cons), Lady Vox,
//   Cazic-Thule (19), Coercer T`vala (23), Sulgar, Zahal the Vile, every guard and merchant.
// So a con without the marker never makes a mob not named: `rare: false` says only "not a rare spawn".
// One name can be two mobs (`a death beetle`: plain in Unrest, a rare in Nagafen's Lair), so cons are
// read in the zone asked about when one is given.
//
// PURE, relative value imports (the shared/planner house rule).

import { zoneKey } from '../zones'
import { isNamed, mobKey } from './itemSupply'

/** One mob's cons in one zone, as the engine serves them (`zoneTallies.ts MobCon` fits). */
export interface ConRow {
  mob: string
  /** the zone as the zone line printed it; '' before the log's first one */
  zone: string
  n: number
  /** a con called it a rare creature */
  rare?: boolean
}

/** Why the data calls it named or not. */
export type NamedReason = 'sole-dropper' | 'name' | 'common-name' | 'no-name'

export interface NamedVerdict {
  /** the data's answer (`isNamed`); a con never changes it */
  named: boolean
  namedReason: NamedReason
  /** a con said "a rare creature"; false: conned, never with the marker; 'unknown': never conned (there) */
  rare: boolean | 'unknown'
  /** the cons read for `rare` */
  rareCons: number
}

export interface NamedInputs {
  /** the zone (or the zones) the mob stands in: only cons there count; none given, every con of the name */
  zone?: string | readonly string[]
  /** mobs that alone drop some piece of gear (`soleDroppers.ts`) */
  soleDroppers?: ReadonlySet<string>
  /** the player's cons */
  cons?: readonly ConRow[]
}

/** The cons by `mobKey`, built once per list. */
const INDEX = new WeakMap<readonly ConRow[], Map<string, ConRow[]>>()

function consOf(cons: readonly ConRow[], key: string): readonly ConRow[] {
  let index = INDEX.get(cons)
  if (index === undefined) {
    index = new Map()
    for (const c of cons) {
      const k = mobKey(c.mob)
      const list = index.get(k)
      if (list === undefined) index.set(k, [c])
      else list.push(c)
    }
    INDEX.set(cons, index)
  }
  return index.get(key) ?? []
}

function zonesOf(zone: NamedInputs['zone']): Set<string> | null {
  const list = zone === undefined ? [] : typeof zone === 'string' ? [zone] : zone
  const keys = new Set(list.map((z) => zoneKey(z)).filter((k) => k !== ''))
  return keys.size === 0 ? null : keys
}

/** What the player's cons say of `mob` (in `zone` when given). */
export function rareSpawn(mob: string, cons: readonly ConRow[] | undefined, zone?: NamedInputs['zone']): { rare: boolean | 'unknown'; rareCons: number } {
  const zones = zonesOf(zone)
  const mine = consOf(cons ?? [], mobKey(mob)).filter((c) => zones === null || zones.has(zoneKey(c.zone)))
  const n = mine.reduce((sum, c) => sum + c.n, 0)
  if (mine.length === 0) return { rare: 'unknown', rareCons: 0 }
  return { rare: mine.some((c) => c.rare === true), rareCons: n }
}

/** Named by the data, and a rare spawn by the cons, each with its ground. */
export function namedVerdict(mob: string, inputs: NamedInputs = {}): NamedVerdict {
  const name = mob.trim()
  const { rare, rareCons } = rareSpawn(name, inputs.cons, inputs.zone)
  if (name === '') return { named: false, namedReason: 'no-name', rare, rareCons }
  // `isNamed`'s two rules told apart, the drops first as there (an `a`/`an` name is never a sole dropper).
  const bySole = inputs.soleDroppers?.has(mobKey(name)) === true && !/^an? /i.test(name)
  const named = bySole || isNamed(name)
  const namedReason: NamedReason = bySole ? 'sole-dropper' : named ? 'name' : 'common-name'
  return { named, namedReason, rare, rareCons }
}

/** One spawn with a named's loot: named by the data, or a rare spawn by the cons. */
export const namedOrRare = (v: Pick<NamedVerdict, 'named' | 'rare'>): boolean => v.named || v.rare === true
