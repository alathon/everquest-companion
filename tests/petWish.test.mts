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
const ctx = { baseHit: 40, dw: 0.55, cleave: 0.25 }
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
  assert.equal(newerPetGear(b, { ...b, items: [...b.items] }), b, 'the same check: the stored copy, so its identity holds across snapshots')
})

test('no pet picked: the rule falls back to WAR, every summoned pet being a Warrior', () => {
  const s = petSetup([], ['SHM'] as never[], 50, () => undefined)
  assert.deepEqual(s.rule.pairs, [['WAR']])
  assert.equal(s.petLevel, null)
})

test('Pet facts: one row per pet type at your level, dual wield start levels from the Pet Guide with "?" as unknown', async () => {
  const { petFactRows, PET_RULES } = await import('../src/shared/pets/petRules')
  const { PET_FAMILIES, petDualWield, petFamily, petTierAt } = await import('../src/shared/pets/petFacts')
  const rows = petFactRows({ mine: ['SHM'] as never[], level: 50, rank: 10, rankOf: (spell) => (spell === 'Frenzied Spirit' ? 10 : undefined) })
  assert.equal(rows.length, PET_FAMILIES.length)
  const shm = rows.find((r) => r.family.id === 'shm')
  assert.equal(shm?.tier.spell, 'Frenzied Spirit')
  assert.equal(shm?.yours, true)
  assert.equal(shm?.ownRank, 10, 'your rank from the cast line')
  assert.equal(shm?.petLevel, 46, 'Frenzied Spirit X at 50: 36 + 10, as the Pet window shows')
  assert.equal(shm?.damage, 40, 'fist 20 x (1 + 10/10)')
  assert.equal(rows.find((r) => r.family.id === 'enc')?.dualsYet, 'unknown', 'the guide says "?"')
  const low = petFactRows({ mine: [] as never[], level: 1, rank: 0, rankOf: () => undefined })
  assert.equal(low.find((r) => r.family.id === 'bst')?.dualsYet, 'no', 'a level 1 warder is below its dual wield level 5')
  assert.equal(low.find((r) => r.family.id === 'shm')?.ownRank, null)
  assert.equal(petFamily('bst')?.dualWieldFrom, 5)
  assert.equal(petFamily('shm')?.dualWieldFrom, null)
  const bst = petFamily('bst')!
  assert.equal(petDualWield(bst, petTierAt(bst, 4), 4), 0, 'below its dual wield level the pet uses one hand')
  assert.ok(PET_RULES.some((r) => r.status === 'Verified' && /current loadout/.test(r.rule)))
})
