// shared/zoneLootRare.ts — the player's own "rare creature" cons on the Zone & loot overlay (owner,
// 2026-11-28: "named will also say Rare Creature in cons btw").
//
// A mob a con called "a rare creature" in this zone goes in Rare / Named with a small "rare" tag, even
// when the data calls it common (the Guk ghouls, a kobold champion, a guano harvester). Named stays the
// data's (`isNamed` in zoneLootBuild.ts): a con without the marker moves nothing, since the game never
// marks a boss or a city NPC (planner/namedVerdict.ts has the measurements). A raid mob stays in Raid.
//
// Two feeds, the same join: main's, every character's saved Gaps snapshot (main/rareSpawnCons.ts);
// the overlay's, the live consider list (`ringRareCons`).

import { rareSpawn, type ConRow } from './planner/namedVerdict'
import type { ConsiderRow } from './types'
import type { ZoneLootMob, ZoneLootPack } from './zoneLoot'

/** The pack with every mob the cons call a rare creature here marked and moved into Rare / Named; the same pack when none is. */
export function withRareSpawns(pack: ZoneLootPack, cons: readonly ConRow[]): ZoneLootPack {
  if (cons.length === 0 || pack.mobs.length === 0) return pack
  let changed = false
  const mobs = pack.mobs.map((m): ZoneLootMob => {
    if (m.rareSpawn === true || !conRare(m, cons, pack.zone)) return m
    changed = true
    const { phFor: _ph, ...rest } = m
    return { ...rest, section: m.section === 'raid' ? 'raid' : 'rare', rareSpawn: true }
  })
  return changed ? { ...pack, mobs } : pack
}

/** A con in this zone, by its name or one of its other names, said "a rare creature". */
function conRare(m: ZoneLootMob, cons: readonly ConRow[], zone: string): boolean {
  return [m.name, ...m.aliases].some((name) => rareSpawn(name, cons, zone).rare === true)
}

/** The live consider list's marked cons. */
export function ringRareCons(rows: readonly ConsiderRow[] | null): ConRow[] {
  return (rows ?? []).filter((r) => r.rare).map((r) => ({ mob: r.mob, zone: r.zone ?? '', n: r.cons, rare: true }))
}
