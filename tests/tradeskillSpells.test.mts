// The player spells that make a material (src/shared/tradeskillSpells.ts; owner, 2026-12-04: "you
// still haven't fixed the Vial of Distilled Mana, but you tell me it's crafted"): the summon
// effect read, the join the book carries, and the words. Fixtures first, then the committed data.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json' with { type: 'json' }
import spellsJson from '../src/main/data/spells.json' with { type: 'json' }
import { buildItemDbIndex, type ItemDbFile } from '../src/main/itemsDb'
import { buildTradeskillBook } from '../src/main/tradeskillBook'
import { indexBook } from '../src/shared/tradeskillBook'
import { castersText, spellMadeLabel, spellMadeText, summonIndex, summonedItem, type SummonSpellRow } from '../src/shared/tradeskillSpells'

test('a summon effect names its item, with or without a count; any other effect names none', () => {
  assert.equal(summonedItem('Summon Item: Vial of Distilled Mana'), 'Vial of Distilled Mana')
  assert.equal(summonedItem('Summon Item: Vial of Distilled Mana x 5'), 'Vial of Distilled Mana')
  assert.equal(summonedItem('  summon item:  Enchanted Gold Bar  '), 'Enchanted Gold Bar')
  assert.equal(summonedItem('Summon Pet: Level 31 Animation'), null)
  assert.equal(summonedItem('Increase Current Mana by 1 per tick'), null)
})

const SPELLS: SummonSpellRow[] = [
  { name: 'Mass Distill Mana', classes: '* Enchanter - Level 39', effects: ['Summon Item: Vial of Distilled Mana x 5'] },
  { name: 'Distill Mana', classes: '* Enchanter - Level 38', effects: ['Summon Item: Vial of Distilled Mana'] },
  // The data holds some names twice: listed once.
  { name: 'Distill Mana', classes: '* Enchanter - Level 38', effects: ['Summon Item: Vial of Distilled Mana'] },
  // No class states a level: an NPC's spell makes nothing a player can use.
  { name: 'Boneshear', classes: 'This spell is cast by NPCs only.', effects: ['Summon Item: Bone Chips'] },
  { name: 'Imbue Amber', classes: '* Cleric - Level 29 * Shaman - Level 29', effects: ['Summon Item: Imbued Amber'] },
  { name: 'Clarity', classes: '* Enchanter - Level 29', effects: ['Increase Mana Regen by 7'] }
]

test('the join lists each item a player spell summons, its spells lowest level first, NPC spells and other effects left out', () => {
  const index = summonIndex(SPELLS, (item) => item.toLowerCase())
  assert.deepEqual([...index.keys()].sort(), ['imbued amber', 'vial of distilled mana'])
  const vial = index.get('vial of distilled mana') ?? []
  assert.deepEqual(vial.map((s) => s.name), ['Distill Mana', 'Mass Distill Mana'])
  assert.deepEqual(vial[0].casters, [{ cls: 'ENC', level: 38 }])
})

test('the words: "Made by spell:" for one, "Made by spells:" for several, each with who casts it at what level', () => {
  const index = summonIndex(SPELLS, (item) => item.toLowerCase())
  const vial = index.get('vial of distilled mana') ?? []
  const amber = index.get('imbued amber') ?? []
  assert.equal(spellMadeLabel(amber), 'Made by spell:')
  assert.equal(spellMadeLabel(vial), 'Made by spells:')
  assert.equal(castersText(amber[0]), '(Cleric, level 29; Shaman, level 29)')
  assert.equal(spellMadeText(vial.slice(0, 1)), 'Made by spell: Distill Mana (Enchanter, level 38)')
  assert.equal(spellMadeText(vial), 'Made by spells: Distill Mana (Enchanter, level 38), Mass Distill Mana (Enchanter, level 39)')
  assert.equal(spellMadeText([]), '')
})

test("COMMITTED DATA: the five materials a recipe page calls Crafted that a spell makes carry their spells (owner's Vial of Distilled Mana)", () => {
  const items = buildItemDbIndex(itemsJson as unknown as ItemDbFile)
  const index = indexBook(buildTradeskillBook(items, new Map(), (spellsJson as unknown as { spells: SummonSpellRow[] }).spells))
  const vial = index.materials.get('vial of distilled mana')?.spells ?? []
  assert.ok(vial.length > 0, 'Vial of Distilled Mana has its spells')
  assert.equal(vial[0].name, 'Distill Mana')
  assert.match(spellMadeText(vial), /^Made by spells?: Distill Mana \(Enchanter, level \d+\)/)
  for (const key of ['vial of clear mana', 'vial of viscous mana', 'vial of purified mana', 'enchanted platinum bar']) {
    assert.ok((index.materials.get(key)?.spells ?? []).length > 0, key)
  }
  // Built without spells, no material says a spell makes it.
  const bare = indexBook(buildTradeskillBook(items, new Map()))
  assert.ok([...bare.materials.values()].every((m) => m.spells === undefined))
})
