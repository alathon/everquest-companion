// ITEM DISPLAY NAME — a Plane of Sky wind rune reads the way the game's Currencies tab names it.
//
// Owner, 2026-12-02: the app showed "Wind Rune Geza" (the item's name, which the loot line, the wiki
// and posky.json all use) where the game's own Currencies tab says "Geza Wind Runes". The ask: draw
// "<Name> Wind Rune" for one and "<Name> Wind Runes" otherwise, everywhere a rune is shown, while
// every lookup, link, count and log match keeps the real name.
//
// What this suite pins:
//   - the ten runes of the game's Currencies tab, singular and plural;
//   - no count (a bare name) reads as one, and any count but 1 is plural (0 too);
//   - any case in, the canonical spelling out;
//   - every other item name, and a ` +N` name, comes back untouched whatever the count;
//   - the bare `Wind Rune` an older offer line names pluralizes and is otherwise left alone;
//   - every rune the committed Sky data names gets the new form, and the loot line's name (the one
//     the parser matches) is the item name, not the display name.
//
// Run: `node --import tsx --test tests/itemDisplayName.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isWindRuneName, itemDisplayName } from '../src/shared/itemDisplayName'
import poskyRaw from '../src/renderer/src/data/eqlegends/posky.json' with { type: 'json' }
import type { PoskyQuest } from '../src/shared/types'

/** The ten runes the game's Currencies tab lists (owner, 2026-12-02). */
const CURRENCY_TAB = ['Fana', 'Geza', 'Heda', 'Izah', 'Jaka', 'Kala', 'Lena', 'Meda', 'Neza', 'Ozah']

test('the ten Currencies-tab runes read "<Name> Wind Rune" for one, "<Name> Wind Runes" otherwise', () => {
  for (const word of CURRENCY_TAB) {
    const item = `Wind Rune ${word}`
    assert.equal(itemDisplayName(item), `${word} Wind Rune`, item)
    assert.equal(itemDisplayName(item, 1), `${word} Wind Rune`, item)
    assert.equal(itemDisplayName(item, 2), `${word} Wind Runes`, item)
    assert.equal(itemDisplayName(item, 15), `${word} Wind Runes`, item)
  }
})

test('the owner’s examples, word for word', () => {
  assert.equal(itemDisplayName('Wind Rune Geza', 3), 'Geza Wind Runes')
  assert.equal(itemDisplayName('Wind Rune Neza', 1), 'Neza Wind Rune')
  assert.equal(itemDisplayName('Wind Rune Geza'), 'Geza Wind Rune')
})

test('zero is plural, as a count reads in English', () => {
  assert.equal(itemDisplayName('Wind Rune Kala', 0), 'Kala Wind Runes')
})

test('any case in, the canonical spelling out (a lowercased counting key still draws right)', () => {
  assert.equal(itemDisplayName('wind rune geza'), 'Geza Wind Rune')
  assert.equal(itemDisplayName('WIND RUNE OZAH', 4), 'Ozah Wind Runes')
  assert.equal(itemDisplayName('  Wind Rune Lena  '), 'Lena Wind Rune')
})

test('every other item name comes back exactly as given, whatever the count', () => {
  for (const name of ['Azarack Skin', 'Sphinx Claw +1', 'Rune of the Wind', 'Windblown Rune Geza', 'Wind Rune Geza +1', '']) {
    assert.equal(itemDisplayName(name), name)
    assert.equal(itemDisplayName(name, 3), name)
    assert.equal(isWindRuneName(name), false, name)
  }
})

test('the bare `Wind Rune` an older offer line names pluralizes and is otherwise left alone', () => {
  assert.equal(itemDisplayName('Wind Rune'), 'Wind Rune')
  assert.equal(itemDisplayName('Wind Rune', 2), 'Wind Runes')
  assert.equal(isWindRuneName('Wind Rune'), false)
})

test('every rune the committed Sky data names draws in the new form', () => {
  const quests = (poskyRaw as { quests: PoskyQuest[] }).quests
  const runes = new Set<string>()
  for (const q of quests) {
    if (q.rune) runes.add(q.rune)
    for (const it of q.items) if (it.name.toLowerCase().startsWith('wind rune')) runes.add(it.name)
  }
  // Every Currencies-tab rune is in the data (the data names more: Azia, Beza, Caza, Dena, Ena).
  for (const word of CURRENCY_TAB) assert.ok(runes.has(`Wind Rune ${word}`), word)
  for (const r of runes) {
    assert.ok(isWindRuneName(r), r)
    assert.match(itemDisplayName(r), /^[A-Z][a-z]+ Wind Rune$/, r)
    assert.match(itemDisplayName(r, 2), /^[A-Z][a-z]+ Wind Runes$/, r)
  }
})

test('the loot line names the ITEM (what the parser matches), never the display form', () => {
  // The game's own line, kept in a fixture: matching keys on this name, so the display helper must
  // never be what a parser or a count compares against.
  const log = readFileSync(new URL('./fixtures/w14-sky-currency-loot.log', import.meta.url), 'utf8')
  assert.match(log, /You looted a Wind Rune Neza from .* and stored it in your currency/)
  assert.ok(!/Neza Wind Rune/.test(log))
})
