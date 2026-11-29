// Named by the data, a rare spawn by the player's own cons (src/shared/planner/namedVerdict.ts). Owner,
// 2026-11-28: "named will also say Rare Creature in cons btw". Measured on the owner's logs: the marker
// is on rare spawns (often `a`/`an` names) and never on a boss or a city NPC, so a con without it never
// makes a mob not named.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { namedOrRare, namedVerdict, rareSpawn, type ConRow } from '../src/shared/planner/namedVerdict'
import { itemSupply, type SupplyContext } from '../src/shared/planner/itemSupply'
import { soleDroppers } from '../src/shared/planner/soleDroppers'
import { namedOrRareNpc } from '../src/shared/gapLocUpdates'
import type { ItemSource } from '../src/shared/itemSources'

const con = (mob: string, zone: string, n: number, rare = false): ConRow => ({ mob, zone, n, ...(rare ? { rare: true } : {}) })

test('A CON WITH THE MARKER MAKES A RARE SPAWN, AN `a` NAME TOO; NAMED STAYS THE DATA ANSWER', () => {
  const cons = [con('A Spectral Handmaiden', 'Nektropos Castle', 6, true)]
  const v = namedVerdict('A Spectral Handmaiden', { zone: 'Nektropos Castle', cons })
  assert.deepEqual(v, { named: false, namedReason: 'common-name', rare: true, rareCons: 6 })
  assert.equal(namedOrRare(v), true)
})

test('MANY CONS WITHOUT THE MARKER NEVER MAKE A MOB NOT NAMED: A BOSS, A SOLE DROPPER', () => {
  // Lord Nagafen: 9 cons, never the marker (owner's logs); Lady Vox the same.
  const cons = [con('Lord Nagafen', "Nagafen's Lair - Group 4 (Refined)", 9), con('Lady Vox', 'The Permafrost Caverns - Group', 4)]
  assert.deepEqual(namedVerdict('Lord Nagafen', { zone: "Nagafen's Lair", cons }), { named: true, namedReason: 'name', rare: false, rareCons: 9 })
  const sole = new Set(['aqua goblin tidal lord'])
  const tidal = namedVerdict('Aqua goblin tidal lord', { soleDroppers: sole, cons: [con('Aqua goblin tidal lord', "Dagnor's Cauldron", 12)] })
  assert.deepEqual(tidal, { named: true, namedReason: 'sole-dropper', rare: false, rareCons: 12 })
})

test('NEVER CONNED IS UNKNOWN; THE DATA ANSWER STANDS ALONE', () => {
  assert.deepEqual(namedVerdict('Cauldronbubble'), { named: true, namedReason: 'name', rare: 'unknown', rareCons: 0 })
  assert.deepEqual(namedVerdict('a kobold', { cons: [] }), { named: false, namedReason: 'common-name', rare: 'unknown', rareCons: 0 })
  assert.deepEqual(namedVerdict('  '), { named: false, namedReason: 'no-name', rare: 'unknown', rareCons: 0 })
})

test('ONE NAME, TWO MOBS: THE ZONE ASKED ABOUT DECIDES (a death beetle, plain in Unrest, a rare in Nagafen\'s Lair)', () => {
  const cons = [con('A death beetle', 'The Estate of Unrest 4 (Refined)', 4), con('A death beetle', 'The Estate of Unrest', 2), con('A death beetle', "Nagafen's Lair", 1, true)]
  assert.deepEqual(rareSpawn('a death beetle', cons, 'Estate of Unrest'), { rare: false, rareCons: 6 })
  assert.deepEqual(rareSpawn('a death beetle', cons, "Nagafen's Lair"), { rare: true, rareCons: 1 })
  // A catalog row's zones: any of them.
  assert.deepEqual(rareSpawn('a death beetle', cons, ['Lavastorm Mountains', "Nagafen's Lair"]), { rare: true, rareCons: 1 })
  // No zone: every con of the name.
  assert.deepEqual(rareSpawn('a death beetle', cons), { rare: true, rareCons: 7 })
  // Conned elsewhere only: nothing known here.
  assert.deepEqual(rareSpawn('a death beetle', cons, 'Befallen'), { rare: 'unknown', rareCons: 0 })
})

test('THE SOLE-DROPPER RULE IS THE REASON ONLY WHERE THE NAME RULE WOULD NOT NAME IT', () => {
  const sole = new Set(['reclusive ghoul magus', 'lord nagafen', 'kobold champion'])
  assert.equal(namedVerdict('Reclusive ghoul magus', { soleDroppers: sole }).namedReason, 'sole-dropper')
  assert.equal(namedVerdict('Lord Nagafen', { soleDroppers: sole }).namedReason, 'sole-dropper')
  // An `a`/`an` name is never a sole dropper (isNamed's own rule).
  assert.equal(namedVerdict('A kobold champion', { soleDroppers: sole }).named, false)
})

test('PLAIN GEAR MAKES NO SOLE DROPPER: young goblin AND ITS SMALL WOODEN SHIELD', () => {
  const items = [
    { name: 'Small Wooden Shield', slotted: true, plain: true, crafted: false, gone: false, dropsFrom: [{ mob: 'young goblin' }] },
    { name: 'Savant Cap', slotted: true, plain: false, crafted: false, gone: false, dropsFrom: [{ mob: 'reclusive ghoul magus' }] }
  ]
  assert.deepEqual([...soleDroppers(items, [])].sort(), ['reclusive ghoul magus'])
})

test('THE GAPS TEST: A NAMED NPC BY ITS NAME, OR A RARE SPAWN BY A CON IN THAT ZONE', () => {
  const cons = [con('A ghoul sage', 'The Ruins of Old Guk', 3, true), con('Orc centurion', 'Crushbone', 5)]
  assert.equal(namedOrRareNpc('A ghoul sage', 'The Ruins of Old Guk 4 (Refined)', cons), true)
  assert.equal(namedOrRareNpc('A ghoul sage', 'Befallen', cons), false)
  assert.equal(namedOrRareNpc('Orc centurion', 'Crushbone', cons), false)
  assert.equal(namedOrRareNpc('Guard Gonin', 'Butcherblock Mountains', [con('Guard Gonin', 'Butcherblock Mountains', 25)]), true)
})

test('THE SUPPLY ESTIMATE PRICES A RARE SPAWN AS NAMED, BY THE PLAYER\'S CONS IN ITS ZONE', () => {
  const merged: ItemSource[] = [{ mob: 'A ghoul sage', zones: ['Ruins of Old Guk'] }]
  const base: SupplyContext = { camp: () => ({ respawn: 1200, up: 1, loot: 4 }), raid: { mobs: new Set(), zones: new Set() }, rewards: () => [] }
  const item = { key: 'ghoulbane test item', playerCrafted: false }
  const common = itemSupply(item, merged, base).perWeek ?? 0
  const rare = itemSupply(item, merged, { ...base, cons: [con('A ghoul sage', 'The Ruins of Old Guk', 3, true)] }).perWeek ?? 0
  assert.ok(rare > common, `rare ${String(rare)} > common ${String(common)}`)
  // A con without the marker prices it as before.
  assert.equal(itemSupply(item, merged, { ...base, cons: [con('A ghoul sage', 'The Ruins of Old Guk', 9)] }).perWeek ?? 0, common)
})
