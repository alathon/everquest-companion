// What a proc does for the pet (src/shared/pets/petProcWorth.ts), the order every Pet Den proc list
// uses (owner's choice via the coordinator, 2026-12-05: rank by what the proc does, not by required
// level; damage and haste first by size, then debuffs, then utility, level only a tie-break). The
// spells are the committed spell list's own rows (tests/petProcSpells.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOOST_SEC_CAP, compareProcs, compareProcWorth, procScale, procWorth, procWorthOf, worthWords, type ProcSpell } from '../src/shared/pets/petProcWorth'
import { PROC_SPELLS, SCALE_46 } from './petProcSpells.mts'

const worth = (name: string) => procWorth(PROC_SPELLS[name], SCALE_46)
const WORTH = procWorthOf((n) => PROC_SPELLS[n], SCALE_46)

test('THE OWNER`S CASE: Haste (25) ranks above Dismiss Summoned (30), which only hits summoned mobs', () => {
  assert.equal(worth('Dismiss Summoned').kind, 'utility')
  assert.equal(worth('Dismiss Summoned').text, '244 damage, only hits Construct/Elemental')
  assert.ok(compareProcs(WORTH, { name: 'Haste', reqLevel: 25 }, { name: 'Dismiss Summoned', reqLevel: 30 }) < 0)
})

test('damage is the spell`s own figure at the pet`s level, DoT ticks included', () => {
  assert.deepEqual(worth('Boil Blood'), { kind: 'damage', value: 469, text: '469 damage over 42 s' })
  assert.deepEqual(worth('Earthquake'), { kind: 'damage', value: 246, text: '246 damage' }, 'the ramp stops at its last level, 39')
  assert.equal(worth('Soul Leech').value, 75, 'a lifetap counts its damage')
})

test('a boost is its percent of the pet`s melee damage per second over its length: haste 32% at 46 for 3 ticks', () => {
  const haste = worth('Haste')
  assert.equal(haste.kind, 'boost')
  assert.equal(haste.text, 'haste 32%, 3 ticks')
  assert.equal(Math.round(haste.value), Math.round((60 * 18 * 32) / 100))
  // A permanent buff counts the cap: a longer buff is refreshed before it ends.
  assert.equal(worth('Yaulp II').value, (60 * BOOST_SEC_CAP * 20 * 0.1) / 100, 'STR +20 at 0.1% a point, AC adds no damage')
  assert.equal(worth('Yaulp II').text, 'STR +20, Permanent')
})

test('a debuff lowers the target; snare and a page with no line are utility; a spell the list lacks is unknown', () => {
  assert.deepEqual(worth('Tashania'), { kind: 'debuff', value: 0, text: 'lowers Magic resist' })
  const slow: ProcSpell = { found: true, nature: 'detrimental', targetType: 'Single', durationText: '3 Min', effects: ['Decrease Attack Speed by 25%'] }
  assert.equal(procWorth(slow, SCALE_46).text, 'slows 25%')
  assert.equal(worth('Snare').kind, 'utility')
  assert.equal(worth('Laceration').kind, 'utility')
  assert.equal(procWorth(undefined, SCALE_46).kind, 'unknown')
  assert.equal(procWorth({ found: false, nature: 'unknown' }, SCALE_46).kind, 'unknown')
})

test('the order: damage and haste by size, then debuffs, then utility, then unknown; level only breaks a tie', () => {
  const names = ['Dismiss Summoned', 'Tashania', 'Ykesha', 'Haste', 'Soul Leech', 'Boil Blood', 'Yaulp II', 'Earthquake', 'Nowhere']
  const level: Record<string, number> = { Ykesha: 37, 'Soul Leech': 45 }
  const sorted = [...names].sort((a, b) => compareProcs(WORTH, { name: a, reqLevel: level[a] }, { name: b, reqLevel: level[b] }))
  assert.deepEqual(sorted, ['Boil Blood', 'Haste', 'Earthquake', 'Yaulp II', 'Soul Leech', 'Ykesha', 'Tashania', 'Dismiss Summoned', 'Nowhere'])
  assert.equal(compareProcWorth(worth('Soul Leech'), worth('Ykesha')), 0, 'the same damage: a tie the level breaks')
})

test('the scale: the pet`s level and its damage per main-hand round over its delay, its cleave included', () => {
  const ctx = { baseHit: 40, dw: 0, cleave: 0.25 }
  assert.deepEqual(procScale(46, ctx, [28], []), { level: 46, hitPerSec: 50 / 2.8 })
  assert.deepEqual(procScale(null, ctx, [], []), { level: 50, hitPerSec: 50 / 3 }, 'no pet picked: level 50, delay 3.0 s')
})

test('a lookup that has not answered is not remembered; one that has is', () => {
  let ready = false
  const of = procWorthOf((n) => (ready ? PROC_SPELLS[n] : undefined), SCALE_46)
  assert.equal(of('Haste').kind, 'unknown')
  ready = true
  assert.equal(of('Haste').kind, 'boost')
  assert.equal(worthWords(of('Haste')), ' (haste 32%, 3 ticks)')
  assert.equal(worthWords(of('Snare')), '')
})
