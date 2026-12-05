// The pet wishlist (src/shared/pets/petWish.ts): what the pets could use that the character does
// not own, by gain over the best owned copy for the same wear slot; era gate; search.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GearRow } from '../src/shared/planner/gear'
import type { PetCandidate } from '../src/shared/pets/petPlan'
import { filterPetWish, petWishRows, type PetWishSource } from '../src/shared/pets/petWish'
import { togglePetType, sanitizePetTypes, defaultPetTypes, newerPetGear, petSetup } from '../src/shared/pets/petSetup'

const row = (name: string, slots: string[], classes: string[], stats: Record<string, number>): PetWishSource =>
  ({ key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots, classes, races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats, effects: [] }) as unknown as PetWishSource
const owned = (r: GearRow): PetCandidate => ({ id: r.name, label: r.name, row: r, where: 'Bank 1, slot 1', onPet: false, worn: false, proc: null })

const rule = { pairs: [['WAR', 'BST']] as never[], mine: ['WAR', 'SHM'] as never[] }
const ctx = { baseHit: 40, dw: 0.55, casts: true }
const STR_BELT = row('Strong Belt', ['WAIST'], ['WAR'], { STR: 10 })
const BIG_BELT: PetWishSource = { ...row('Giant Belt', ['WAIST'], ['WAR'], { STR: 30 }), dropMobs: ['a giant'], dropZones: ['Rathe Mountains'] }
const SMALL_BELT = row('Weak Belt', ['WAIST'], ['WAR'], { STR: 5 })
const ROGUE_MASK = row('Rogue Mask', ['FACE'], ['ROG'], { DEX: 20 })
const KUNARK_BELT = row('Kunark Belt', ['WAIST'], ['WAR'], { STR: 50 })

const input = (index: PetWishSource[]) => ({ index, owned: [owned(STR_BELT)], rule, ctx, mode: 'damage' as const, hidden: (r: GearRow) => r.name === 'Kunark Belt' })

test('the wishlist lists only gains over the best owned copy, biggest first, never what you own, never out of era', () => {
  const rows = petWishRows(input([STR_BELT, BIG_BELT, SMALL_BELT, ROGUE_MASK, KUNARK_BELT]))
  assert.deepEqual(rows.map((r) => r.row.name), ['Giant Belt'], 'the owned belt, the weaker belt, the unusable mask and the out-of-era belt stay off')
  assert.equal(rows[0].slot, 'WAIST')
  assert.ok(rows[0].gain > 0)
})

test('the wishlist search reaches the drop mob and zone', () => {
  const rows = petWishRows(input([BIG_BELT]))
  assert.equal(filterPetWish(rows, 'ALL', 'rathe').length, 1)
  assert.equal(filterPetWish(rows, 'FACE', '').length, 0)
})

test('pet picks: toggle keeps one and at most three, a stored list is read back clean, defaults follow the loadout', () => {
  assert.deepEqual(togglePetType(['shm'], 'shm'), ['shm'], 'the last pick stays')
  assert.deepEqual(togglePetType(['shm', 'bst', 'nec'], 'enc'), ['bst', 'nec', 'enc'], 'the oldest drops past three')
  assert.deepEqual(sanitizePetTypes(['shm', 'nope', 'shm', 'bst']), ['shm', 'bst'])
  assert.equal(sanitizePetTypes('x'), null)
  assert.deepEqual(defaultPetTypes(['WAR', 'MNK', 'SHM'] as never[], 50), ['shm'])
  assert.deepEqual(defaultPetTypes(['MAG', 'NEC'] as never[], 40), ['magWater', 'nec'])
})

test('the kept check: the newer of the stored one and the log\'s wins', () => {
  const a = { ts: 1, items: [] }
  const b = { ts: 2, items: [{ slot: 'Primary', name: 'Fangol +10' }] }
  assert.equal(newerPetGear(a, b), b)
  assert.equal(newerPetGear(b, a), b)
  assert.equal(newerPetGear(b, null), b)
})

test('no pet picked: the rule falls back to WAR, every summoned pet being a Warrior', () => {
  const s = petSetup([], ['SHM'] as never[], 50, () => undefined)
  assert.deepEqual(s.rule.pairs, [['WAR']])
  assert.equal(s.petLevel, null)
})
