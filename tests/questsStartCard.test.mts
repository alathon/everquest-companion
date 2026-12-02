// The Start card: capped lists (Shaman Epic showed 60 say lines; 156 pages have more than 6), and
// "Not stated" for infobox values that are not names (The Worldly Path: start zone "None, this is a
// Custom Quest", giver "User:Jaruden").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { capList, isStatedName, questGivers, questStart } from '../src/shared/quests/questPageView'

test('a list shows its first N and how many more, all of it once expanded', () => {
  const sixty = Array.from({ length: 60 }, (_, i) => i)
  assert.deepEqual(capList(sixty, 6, false), { shown: [0, 1, 2, 3, 4, 5], more: 54 })
  assert.equal(capList(sixty, 6, true).shown.length, 60)
  assert.deepEqual(capList([1, 2], 6, false), { shown: [1, 2], more: 0 })
})

test('a sentence, None or a wiki user page is not a stated name', () => {
  assert.equal(isStatedName('None, this is a Custom Quest'), false)
  assert.equal(isStatedName('User:Jaruden'), false)
  assert.equal(isStatedName('Talk to the guard near the gate and then go to the docks.'), false)
  assert.equal(isStatedName('Nonesuch Harbor'), true)
  assert.equal(isStatedName('North Freeport'), true)
  assert.deepEqual(questGivers({ giver: 'User:Jaruden' }), [])
  assert.deepEqual(questGivers({ giver: 'Groflah Steadirt (-211, -884), Bob' }), ['Groflah Steadirt', 'Bob'])
  assert.equal(questStart({ name: 'W', page: 'W', startZone: 'None, this is a Custom Quest' }, undefined, {}).zone, undefined)
})
