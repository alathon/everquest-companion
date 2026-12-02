// THE SUGGESTED PANE'S DIFF AS SWAPS (src/shared/spellSetSwaps.ts; fork #13). Owner, 2026-12-01, on the
// old − / + / ↑ diff: "perhaps highlight the spell that's being recommended to change". THE CLAIM: each
// row is one change, "your spell → suggested spell": older rungs with their newer rung first, then what
// only you hold with what only the suggestion holds in the suggestion's order, then adds or drops;
// what both hold is counted apart; no spell is on two rows.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { pairSavedWithSuggested, type SpellSetPair } from '../src/shared/spellSetSuggest'
import { sameLine, swapsFromPairs, swapsHeader, type SpellSwap } from '../src/shared/spellSetSwaps'

const gem = (name: string, level = 1): { name: string; level: number } => ({ name, level })
const brief = (s: SpellSwap<{ name: string }>): string => `${s.kind}: ${s.out ?? '-'} → ${s.in?.name ?? '-'}`

function row(name: string, level: number, replaces?: string): UnlockSpell {
  return { name, at: [{ cls: 'CLR', level }], upgradeCategory: 'heal', line: 'Heal line', ...(replaces === undefined ? {} : { replaces: [{ name: replaces, cls: 'CLR' }] }) } as UnlockSpell
}
const LADDER = [row('Minor Healing', 1), row('Light Healing', 4, 'Minor Healing'), row('Healing', 10, 'Light Healing'), row('Healing Light', 45, 'Healing')]
const AT50 = { classes: ['CLR'] as never, level: 50 }

test("swaps: the owner's Gamma Heals (three older rungs of one line) against the CLR 50 Heals, no spell twice", () => {
  const suggested = [gem('Promised Renewal', 39), gem('Sacred Echo', 43), gem('Healing Light', 45), gem('Celestial Healing', 44), gem('Word of Healing', 45)]
  const p = pairSavedWithSuggested(['Minor Healing', 'Light Healing', 'Healing'], suggested, LADDER, AT50)
  const { swaps, same } = swapsFromPairs(p.pairs)
  assert.deepEqual(swaps.map(brief), [
    'upgrade: Minor Healing → Healing Light',
    'swap: Light Healing → Promised Renewal',
    'swap: Healing → Sacred Echo',
    'add: - → Celestial Healing',
    'add: - → Word of Healing'
  ])
  assert.deepEqual(same, [])
  const named = swaps.flatMap((s) => [s.out, s.in?.name]).filter((n) => n !== undefined)
  assert.equal(new Set(named).size, named.length, 'Healing Light is the upgrade target once, not named again on the other older rungs')
  assert.equal(swapsHeader('Gamma Heals', swaps.length), 'To match the suggestion, change 5 spells in Gamma Heals:')
})

test('swaps: plain pairs take the suggestion in its order (best first); the rest are drops', () => {
  const pairs: SpellSetPair<{ name: string }>[] = [
    { kind: 'same', saved: 'stamina', suggested: { name: 'Stamina' } },
    { kind: 'yours', saved: 'Resist Cold' },
    { kind: 'yours', saved: 'Resist Fire' },
    { kind: 'yours', saved: 'Resist Poison' },
    { kind: 'suggested', suggested: { name: 'Chloroplast' } },
    { kind: 'suggested', suggested: { name: 'Alacrity' } }
  ]
  const { swaps, same } = swapsFromPairs(pairs)
  assert.deepEqual(swaps.map(brief), ['swap: Resist Cold → Chloroplast', 'swap: Resist Fire → Alacrity', 'drop: Resist Poison → -'])
  assert.deepEqual(same.map((g) => g.name), ['Stamina'], 'what both hold, as the suggestion names it')
})

test('swaps: upgrades come first, in suggestion order, before plain swaps', () => {
  const pairs: SpellSetPair<{ name: string }>[] = [
    { kind: 'same', saved: 'Gate', suggested: { name: 'Gate' } },
    { kind: 'older', saved: 'Clarity', suggested: { name: 'Clarity II' } },
    { kind: 'older', saved: 'Healing', suggested: { name: 'Greater Healing' } },
    { kind: 'yours', saved: 'Bind Affinity' },
    { kind: 'suggested', suggested: { name: 'Celerity' } }
  ]
  assert.deepEqual(swapsFromPairs(pairs).swaps.map(brief), [
    'upgrade: Clarity → Clarity II',
    'upgrade: Healing → Greater Healing',
    'swap: Bind Affinity → Celerity'
  ])
})

test('swaps: a spell held in two gems is on one row only', () => {
  const p = pairSavedWithSuggested(['Gate', 'Gate', 'Root'], [gem('Gate'), gem('Snare')], [], AT50)
  const { swaps, same } = swapsFromPairs(p.pairs)
  assert.deepEqual(same.map((g) => g.name), ['Gate'])
  assert.deepEqual(swaps.map(brief), ['swap: Root → Snare'], 'the second Gate is not listed as a spell to swap out')
})

test('swaps: a set that matches has no rows; the header says so', () => {
  const p = pairSavedWithSuggested(['Gate', 'Snare'], [gem('Snare'), gem('Gate')], [], AT50)
  const { swaps, same } = swapsFromPairs(p.pairs)
  assert.deepEqual(swaps, [])
  assert.deepEqual(same.map((g) => g.name), ['Snare', 'Gate'])
  assert.equal(swapsHeader('Utility', 0), 'Utility already matches the suggestion.')
  assert.equal(swapsHeader('Utility', 1), 'To match the suggestion, change 1 spell in Utility:')
})

test('the collapsed line of what both hold', () => {
  assert.equal(sameLine(1), '1 spell already matches')
  assert.equal(sameLine(4), '4 spells already match')
})
