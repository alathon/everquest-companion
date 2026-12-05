// shared/scrollSpell.ts: the spell a scroll's item name teaches (owner, 2026-12-05: a spell name written where
// an item goes, "Spell: Gather Shadows" on the Monk Epic Quest page, shows the app's spell card). Names as the
// quest pages and the game write them.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scrollSpellName } from '../src/shared/scrollSpell'
import { soldLink } from '../src/shared/gapItemsSold'

test('a scroll names its spell; a song too; any other name is no scroll', () => {
  assert.equal(scrollSpellName('Spell: Gather Shadows'), 'Gather Shadows')
  assert.equal(scrollSpellName('Spell: Vocarate: Air'), 'Vocarate: Air')
  assert.equal(scrollSpellName("Song: Selo's Accelerando"), "Selo's Accelerando")
  assert.equal(scrollSpellName('spell:True North'), 'True North')
  assert.equal(scrollSpellName('Spellbook'), undefined)
  assert.equal(scrollSpellName('Spell:'), undefined)
  assert.equal(scrollSpellName('Glowing Sword Hilt'), undefined)
})

test("the merchant page's scroll link reads the same rule", () => {
  assert.equal(soldLink('Spell: Animate Dead'), '[[Animate Dead|Spell: Animate Dead]]')
  assert.equal(soldLink('Bone Chips'), '{{:Bone Chips}}')
})
