// The Spellbook's "I have" / "I don't have" filter (PR #31, alathon, 2026-12-12): what the book proves,
// and how it composes with the tab's other filters. On screen: tests/e2e/spellbook-ownership.e2e.mts.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bookWithScribed } from '../src/shared/ownedLog'
import { admitsSpellOwnership, spellbookOwnedKeys } from '../src/shared/spellbookOwnership'
import { spellbookCorpus, spellbookRowsOf, type SpellbookQuery } from '../src/shared/spellbook'
import type { UnlockSpell } from '../src/shared/levelUnlocks'

const at = '2026-12-12T10:00:00Z'
const stamp = Date.parse(at)
const log = { scribed: [{ name: 'Clarity', ts: stamp - 1 }, { name: 'Gate', ts: stamp + 1 }], keyRing: [], depot: [] }

test('the export plus strictly newer scribing is the book; a sighting before the export is not in it', () => {
  const owned = spellbookOwnedKeys(bookWithScribed({ at, names: ['Minor Healing'] }, log))
  assert.equal(admitsSpellOwnership('Minor Healing', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Minor Healing', 'missing', owned), false)
  assert.equal(admitsSpellOwnership('Gate', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Clarity', 'missing', owned), true)
})

test('case, apostrophes and mote ranks match; numbered spells stay apart', () => {
  const owned = spellbookOwnedKeys({ names: [' bUrNoUt III X ', 'Clarity', 'Tashina’s Lingering Cry'] })
  assert.equal(admitsSpellOwnership('Burnout III', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Burnout', 'owned', owned), false)
  assert.equal(admitsSpellOwnership('Clarity II', 'owned', owned), false)
  assert.equal(admitsSpellOwnership("Tashina's Lingering Cry", 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Burnout III', 'owned', spellbookOwnedKeys({ names: ['Burnout'] })), false)
})

test('no export, or one not read yet, never calls a spell missing; no filter shows everything', () => {
  for (const book of [null, undefined]) {
    const owned = spellbookOwnedKeys(book)
    assert.equal(owned, null)
    assert.equal(admitsSpellOwnership('Gate', 'missing', owned), false)
    assert.equal(admitsSpellOwnership('Gate', 'owned', owned), false)
    assert.equal(admitsSpellOwnership('Gate', undefined, owned), true)
  }
  assert.equal(admitsSpellOwnership('Gate', 'missing', spellbookOwnedKeys({ names: [] })), true, 'an empty book is a book')
})

test('it filters before newest-only and composes with the other filters', () => {
  const spells: UnlockSpell[] = [
    { name: 'Regeneration', at: [{ cls: 'SHM', level: 23 }] },
    { name: 'Chloroplast', at: [{ cls: 'SHM', level: 39 }], replaces: [{ name: 'Regeneration', cls: 'SHM' }] }
  ]
  const corpus = spellbookCorpus(spells, 0, ['SHM'])
  const owned = spellbookOwnedKeys({ names: ['Regeneration'] })
  const names = (query: SpellbookQuery): string[] => spellbookRowsOf(corpus, query, owned).map((r) => r.name)
  assert.deepEqual(names({ ownership: 'owned', newestOnly: true, classes: ['SHM'] }), ['Regeneration'], 'the newest you have, not hidden behind one you lack')
  assert.deepEqual(names({ ownership: 'missing', newestOnly: true, classes: ['SHM'] }), ['Chloroplast'])
  assert.deepEqual(names({ ownership: 'owned', text: 'chlor' }), [])
  assert.deepEqual(names({ ownership: 'missing', maxLevel: 30 }), [])
  assert.deepEqual(names({ sort: 'level' }), ['Regeneration', 'Chloroplast'])
})
