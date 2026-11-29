// A named mob, by the name the catalog writes (src/shared/planner/itemSupply.ts `isNamed`): the void
// mote ranking prices a named camp and a common mob differently. Owner report, 2026-11-28: `Solusek
// kobold` and `Solusek kobold shaman` were counted as named because they start with a capital.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNamed } from '../src/shared/planner/itemSupply'
import { soleDroppers, type SoleDropItem, type SoleDropMob } from '../src/shared/planner/soleDroppers'

test('A CAPITALISED ZONE OR RACE WORD BEFORE LOWERCASE MOB WORDS IS A COMMON MOB', () => {
  for (const mob of ['Solusek kobold', 'Solusek kobold shaman', 'Iksar exile', 'Di`zok elite guard', 'Greater skeleton (Iksar)', 'Snowfang spearguard']) {
    assert.equal(isNamed(mob), false, mob)
  }
})

test('A NAMED MOB IS STILL NAMED: ONE WORD, EVERY WORD CAPITALISED, A TITLE WITH `the` OR `of`, A POSSESSIVE, A KING', () => {
  for (const mob of ['Cauldronbubble', 'Lord Nagafen', 'Solusek Puppet', 'Ail the Elder', 'Basil the skinner', 'Abomination of Ro', "Nilit's contraption", 'Solusek kobold king', 'Kerran chieftain', 'Cazic Thule (God)']) {
    assert.equal(isNamed(mob), true, mob)
  }
})

test('AN ARTICLE OR A LOWERCASE NAME IS A COMMON MOB, AS BEFORE', () => {
  for (const mob of ['a Solusek kobold', 'An orc pawn', 'The Grand Vizier', 'kobold priest']) assert.equal(isNamed(mob), false, mob)
})

// Owner, 2026-11-28: "if it drops something that ONLY drops from it, it's a named almost guaranteed
// ... Savant cap and dusty bloodstained gloves drop only from the magus." (src/shared/planner/soleDroppers.ts)

const gear = (name: string, dropsFrom: string[], extra: Partial<SoleDropItem> = {}): SoleDropItem => ({
  name,
  slotted: true,
  crafted: false,
  gone: false,
  dropsFrom: dropsFrom.map((mob) => ({ mob })),
  ...extra
})
const mob = (name: string, page: string, drops: string[], extra: Partial<SoleDropMob> = {}): SoleDropMob => ({ name, page, drops, ...extra })

test('THE ONLY DROPPER OF A PIECE OF GEAR IS NAMED WHATEVER ITS CASE: THE MAGUS, BY ITS PAGE AND ITS ITEM PAGE SPELLING', () => {
  // The catalog writes `reclusive ghoul magi` on the page `Reclusive ghoul magus`; the item page writes `reclusive ghoul magus`.
  const mobs = [mob('reclusive ghoul magi', 'Reclusive ghoul magus', ["Savant's Cap", 'Dusty Bloodstained Gloves']), mob('Solusek kobold', 'Solusek Kobold', ['Bronze Helm'])]
  const sole = soleDroppers([gear("Savant's Cap", ['reclusive ghoul magus']), gear('Bronze Helm', ['Solusek kobold', 'a kobold scout'])], mobs)
  assert.equal(isNamed('Reclusive ghoul magus', sole), true)
  assert.equal(isNamed('reclusive ghoul magi', sole), true)
  assert.equal(isNamed('Reclusive ghoul magus'), false, 'by its name alone it is still the common shape')
  assert.equal(isNamed('Solusek kobold', sole), false, 'a second dropper keeps it common')
})

test('A LEADING `The` WITH A SOLE DROP IS NAMED; AN `a` OR `an` NAME NEVER IS', () => {
  const mobs = [mob('The Goblin King', 'The Goblin King', ['Black Iron Girdle']), mob('a spectre', 'A spectre', ['Polished Steel Dirk'])]
  const sole = soleDroppers([gear('Black Iron Girdle', []), gear('Polished Steel Dirk', [])], mobs)
  assert.equal(isNamed('The Goblin King', sole), true)
  assert.equal(isNamed('a spectre', sole), false)
  assert.equal(sole.has('spectre'), false, 'the set leaves an article mob out, so a spelling without the article is not named either')
})

test('THE TRAPS: JUNK, A COMBINE, A MISSING ITEM, AND AN OUT-OF-ERA MOB DO NOT MAKE A MOB NAMED', () => {
  const mobs = [
    mob('kobold priest', 'Kobold priest', ['Kobold Meat', 'Carved Bone Pick', 'Lost Ring']),
    mob('froglok armorer', 'Froglok armorer', ['Singing Steel Bracer'], { outOfEra: true })
  ]
  const items = [
    gear('Kobold Meat', ['kobold priest'], { slotted: false }),
    gear('Carved Bone Pick', ['kobold priest'], { crafted: true }),
    gear('Lost Ring', ['kobold priest'], { gone: true }),
    gear('Singing Steel Bracer', ['froglok armorer'])
  ]
  const sole = soleDroppers(items, mobs)
  assert.deepEqual([...sole], [])
  assert.equal(soleDroppers([gear('Mithril Breastplate', ['kobold priest'])], mobs).has('kobold priest'), true, 'one slotted sole drop is enough')
})

test('A MOB THE CATALOG HAS NO PAGE FOR COUNTS BY THE ITEM PAGE SPELLING', () => {
  const sole = soleDroppers([gear('Donlix Short Sword', ['donlix bonkle']), gear('Wand', ['an odd mole'])], [])
  assert.equal(isNamed('donlix bonkle', sole), true)
  assert.equal(isNamed('an odd mole', sole), false)
})
