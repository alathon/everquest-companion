// `src/shared/spellNumeralNames.json` is what its writer would write today (2026-12-06): the spells
// whose own name ends in a numeral, from spells.json and the activated AAs' texts. A stale file reads
// a new catalog spell `X II` as X at upgrade II. Fix: `npx tsx scripts/gen-spell-numeral-names.mts`.
//
// Run: `node --import tsx --test tests/spellNumeralNames.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AA_TABLE } from '../src/shared/aaTable.generated'
import { nameOwnsNumeral } from '../src/shared/spellKey'
import { spellNumeralNamesFrom } from '../scripts/spellNumeralNamesSource.mts'

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const committed = (read('../src/shared/spellNumeralNames.json') as { names: string[] }).names
const catalog = (read('../src/main/data/spells.json') as { spells: { name: string }[] }).spells.map((s) => s.name)

test('the committed list is what the writer derives from spells.json and the AA table', () => {
  const want = spellNumeralNamesFrom(catalog, AA_TABLE.map((r) => r.text))
  assert.deepEqual(committed, want, 'stale: run `npx tsx scripts/gen-spell-numeral-names.mts`')
})

test('the names the owner and Malkil cast are on it, and a spell upgraded with motes is not', () => {
  for (const name of ['Burnout II', 'Burnout III', 'Burnout IV', 'Cannibalize II', 'Yaulp II', 'Clarity II', 'Weakening Poison I', 'Rune I', 'Monster Summoning II']) {
    assert.equal(nameOwnsNumeral(name), true, name)
  }
  // The spells activated AAs cast (aaTable.generated.ts `Cannibalization I, when activated`).
  assert.equal(nameOwnsNumeral('Cannibalization I'), true)
  assert.equal(nameOwnsNumeral("Frenzied Burnout I"), true)
  // Upgrades: no catalog spell of that name.
  for (const name of ['Cannibalize V', 'Yaulp I', 'Mesmerization III', 'Burnout III X']) {
    assert.equal(nameOwnsNumeral(name), false, name)
  }
})
