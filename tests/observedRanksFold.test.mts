// The engine keys the observed-rank map under its own rule (apostrophes kept); every TypeScript
// reader asks under `spellLineKey` (apostrophes dropped). `normalizeObservedRanks` is the join,
// and it is idempotent so a reader need not know which side wrote the map (2026-09-25).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeObservedRanks, observedRankRow, type ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { debuffAmount } from '../src/shared/resistTerms'
import { SPELLS } from './resistFixtures.mts'

const ENGINE_KEYED: ObservedSpellRanksSnap = {
  "denon's disruptive discord": {
    key: "denon's disruptive discord",
    name: "Denon's Disruptive Discord",
    rank: 4,
    merges: 0,
    firstAt: 1,
    lastAt: 2
  },
  mesmerization: { key: 'mesmerization', name: 'Mesmerization', rank: 3, merges: 0, firstAt: 1, lastAt: 2 }
}

test('an engine-keyed apostrophe line answers under the TypeScript key once normalized', () => {
  assert.equal(observedRankRow(ENGINE_KEYED, "Denon's Disruptive Discord IV"), undefined)
  const folded = normalizeObservedRanks(ENGINE_KEYED)
  assert.equal(observedRankRow(folded, "Denon's Disruptive Discord IV")?.rank, 4)
  assert.equal(observedRankRow(folded, 'Mesmerization VII')?.rank, 3)
  // The row keeps the engine's spelling of its key; only the index moved.
  assert.equal(folded['denons disruptive discord']?.key, "denon's disruptive discord")
  assert.deepEqual(normalizeObservedRanks(folded), folded)
})

test('a resist-debuff key as the engine writes it reaches the client table', () => {
  // The fixture's key is already folded; an engine key with an apostrophe must find the same row.
  assert.equal(debuffAmount("test's malo", 'magic', 60, { "tests malo": SPELLS['test malo'] }), 40)
})

test("AN AA'S CAST IS NO SPELL TIER (2026-12-05): the Warrior AA's `Rampage II` does not make the Enchanter spell tier 2", () => {
  const row = (name: string, extra: Partial<ObservedSpellRanksSnap[string]>): ObservedSpellRanksSnap[string] => ({ key: name.toLowerCase(), name, rank: 0, merges: 0, firstAt: 1, lastAt: 2, ...extra })
  // The owner's archived segment: `rampage` castRank 2, no merge, from 1,621 `You begin casting Rampage II.`
  const snap: ObservedSpellRanksSnap = {
    rampage: row('Rampage', { rank: 2, castRank: 2 }),
    'divine aura': row('Divine Aura', { rank: 3, mergedRank: 3, castRank: 1, merges: 1 }),
    stoicism: row('Stoicism', { rank: 4, castRank: 4 })
  }
  const out = normalizeObservedRanks(snap)
  // A cast the AA may have printed is no witness; with nothing else the line is unknown, never rank 1.
  assert.equal(observedRankRow(out, 'Rampage'), undefined)
  // A merge still proves its tier; the AA-range cast beside it is set aside.
  assert.deepEqual([out['divine aura']?.rank, out['divine aura']?.mergedRank, out['divine aura']?.castRank], [3, 3, undefined])
  // Stoicism's AA is passive: its casts are all the Shaman spell's.
  assert.equal(observedRankRow(out, 'Stoicism IV')?.rank, 4)
  // A cast past the AA's count is the spell's tier.
  assert.equal(observedRankRow(normalizeObservedRanks({ rampage: row('Rampage', { rank: 5, castRank: 5 }) }), 'Rampage')?.rank, 5)
  assert.deepEqual(normalizeObservedRanks(out), out)
})
