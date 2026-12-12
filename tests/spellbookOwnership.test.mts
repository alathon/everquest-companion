import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spellbookOwnedKeys, admitsSpellOwnership } from '../src/shared/spellbookOwnership'
import { spellbookCorpus, spellbookRowsOf } from '../src/shared/spellbook'
import type { UnlockSpell } from '../src/shared/levelUnlocks'

const at = '2026-12-12T10:00:00Z'
const stamp = Date.parse(at)
const log = { scribed: [{ name: 'Clarity', ts: stamp - 1 }, { name: 'Gate', ts: stamp + 1 }], keyRing: [], depot: [] }

test('export plus strictly newer scribing proves ownership; an export supersedes older sightings', () => {
  const owned = spellbookOwnedKeys({ at, names: ['Minor Healing'] }, log)
  assert.equal(admitsSpellOwnership('Minor Healing', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Gate', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Clarity', 'missing', owned), true)
  assert.equal(admitsSpellOwnership('Minor Healing', 'missing', owned), false)
  assert.equal(admitsSpellOwnership('Clarity', 'owned', spellbookOwnedKeys({ at, names: [] }, { ...log, scribed: [{ name: 'Clarity', ts: stamp }] })), false)
})

test('case, apostrophe variants and upgrade ranks match without conflating numbered spells', () => {
  const owned = spellbookOwnedKeys({ at, names: [' bUrNoUt III X ', 'Clarity', 'Tashina’s Lingering Cry'] }, null)
  assert.equal(admitsSpellOwnership('Burnout III', 'owned', owned), true)
  assert.equal(admitsSpellOwnership('Burnout', 'owned', owned), false)
  assert.equal(admitsSpellOwnership('Clarity II', 'owned', owned), false)
  assert.equal(admitsSpellOwnership("Tashina's Lingering Cry", 'owned', owned), true)
  const base = spellbookOwnedKeys({ at, names: ['Burnout'] }, null)
  assert.equal(admitsSpellOwnership('Burnout III', 'owned', base), false)
})

test('missing/loading/invalid export never means all spells are missing; Show all remains available', () => {
  for (const book of [null, undefined, { at: 'invalid', names: [] }]) {
    const owned = spellbookOwnedKeys(book, log)
    assert.equal(owned, null)
    assert.equal(admitsSpellOwnership('Gate', 'missing', owned), false)
    assert.equal(admitsSpellOwnership('Gate', 'owned', owned), false)
    assert.equal(admitsSpellOwnership('Gate', 'all', owned), true)
    assert.equal(admitsSpellOwnership('Gate', undefined, owned), true)
  }
  assert.equal(admitsSpellOwnership('Gate', 'missing', spellbookOwnedKeys({ at, names: [] }, null)), true)
})

test('ownership filters before newest-only and composes with the ordinary query; clearing returns all', () => {
  const spells: UnlockSpell[] = [
    { name: 'Regeneration', at: [{ cls: 'SHM', level: 23 }] },
    { name: 'Chloroplast', at: [{ cls: 'SHM', level: 39 }], replaces: [{ name: 'Regeneration', cls: 'SHM' }] }
  ]
  const corpus = spellbookCorpus(spells, 0, ['SHM'])
  const owned = spellbookOwnedKeys({ at, names: ['Regeneration'] }, null)
  const names = (query: Parameters<typeof spellbookRowsOf>[1]): string[] => spellbookRowsOf(corpus, query, owned).map((r) => r.name)
  assert.deepEqual(names({ ownership: 'owned', newestOnly: true, classes: ['SHM'] }), ['Regeneration'])
  assert.deepEqual(names({ ownership: 'missing', newestOnly: true, classes: ['SHM'] }), ['Chloroplast'])
  assert.deepEqual(names({ ownership: 'owned', text: 'chlor' }), [])
  assert.deepEqual(names({ ownership: 'missing', maxLevel: 30 }), [])
  assert.deepEqual(names({ sort: 'level' }), ['Regeneration', 'Chloroplast'])
})
