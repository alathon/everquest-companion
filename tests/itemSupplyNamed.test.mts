// A named mob, by the name the catalog writes (src/shared/planner/itemSupply.ts `isNamed`): the void
// mote ranking prices a named camp and a common mob differently. Owner report, 2026-11-28: `Solusek
// kobold` and `Solusek kobold shaman` were counted as named because they start with a capital.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNamed } from '../src/shared/planner/itemSupply'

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
