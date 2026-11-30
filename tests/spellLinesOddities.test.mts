// THE SPELL LINE DATA ODDITIES (docs/community/plans/2026-11-29-spell-sets.md, "Open questions",
// the bullet "Data oddities P1 found in spellLines.json"), each pinned where it was fixed:
//
//   1. Cannibalize in the damage tables  -> a Self spell's decrease is the caster's cost (spellMetrics)
//   2. Form of the Bear / Blessing of Temperance as heals -> a 1-a-tick regen is a rider, and a
//      max-HP buff's fill is not a heal (spellMetrics, spellPoolLine, main's hpLines)
//   3. movement split -> right for SHM (Shrew carries Ultravision); BST's merged line split instead
//   5. Blast of Cold / Garrison's Mighty Mana Shock in no line -> added to their nuke lines
//      (McMerin's Feast renamed to the catalog's Cannibalize II beside them)
//   6. Banish Undead the #1 DD -> a row limited to one kind of creature ranks last (bestSpells)
//      and never takes a gem in a suggested set (spellSetSuggest)
//
// Items 4 (two classes' "Direct heal line") and the rest of 5 (Promised Renewal, Feedback,
// Elnerick's Entombment of Ice) are not defects: the plan bullet says why.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from '../scripts/gen-spell-lines'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { loadSpellDb } from '../src/main/data/spellDb'
import { bestSpellsAt, defaultSorts, onlyHitsOf } from '../src/shared/bestSpells'
import { maxHpFillLines, spellMetricsAt } from '../src/shared/spellMetrics'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const DB = loadSpellDb().spells
const catalog = (name: string): (typeof DB)[number] => {
  const s = DB.find((x) => x.name === name)
  assert.ok(s !== undefined, `${name} is in spells.json`)
  return s
}

// ── 1. A SELF SPELL'S DECREASE IS ITS COST ──────────────────────────────────────────────────────

test('1: Cannibalize, Mana Conversion and Lich have no damage figure: the HP they take is the caster’s', () => {
  for (const name of ['Cannibalize', 'Cannibalize II', 'Cannibalize IV', 'Mana Conversion', 'Lich', 'Dark Pact']) {
    const s = catalog(name)
    assert.equal(s.targetType, 'Self')
    assert.equal(spellMetricsAt(s, 50), undefined, name)
  }
})

test('1: the client fallback does not count a Self spell’s negative slot back in', () => {
  const client = { hp: [{ base: -50, max: 0, calc: 0, perTick: false }] }
  assert.equal(spellMetricsAt({ targetType: 'Self', mana: 0 }, 30, client), undefined)
  // The same slot on a targeted spell is damage, as before.
  assert.equal(spellMetricsAt({ targetType: 'Single', mana: 10 }, 30, client)?.damage, 50)
})

test('1: a wiki-lined spell whose every line was ruled out is not handed to the client to re-count', () => {
  const client = { hp: [{ base: -50, max: 0, calc: 0, perTick: false }] }
  const s = { targetType: 'Self', mana: 0, effects: ['Decrease Hitpoints by 50'] }
  assert.equal(spellMetricsAt(s, 30, client), undefined)
})

// ── 2. RIDERS AND FILLS ARE NOT HEALS ───────────────────────────────────────────────────────────

test('2: a flat 1-a-tick regen is a rider; a real regen and a 1-a-tick DoT still count', () => {
  for (const name of ['Form of the Bear', 'Illusion: Troll', 'Phantom Leather']) {
    assert.equal(spellMetricsAt(catalog(name), 50), undefined, name)
  }
  assert.ok((spellMetricsAt(catalog('Regeneration'), 50)?.heal ?? 0) > 0)
  assert.ok((spellMetricsAt(catalog('Disease Cloud'), 1)?.damage ?? 0) > 0, 'a 1-a-tick DoT is damage')
})

test('2: a max-HP buff’s fill is not a heal (Temperance, Blessing of Temperance, Harnessing of Spirit: the only three)', () => {
  const fills = DB.filter((s) => maxHpFillLines(s.effects ?? []).size > 0).map((s) => s.name).sort()
  assert.deepEqual(fills, ['Blessing of Temperance', 'Harnessing of Spirit', 'Temperance'])
  for (const name of fills) {
    assert.equal(spellMetricsAt(catalog(name), 50), undefined, name)
    const row = REAL.spells.find((s) => s.name === name)
    assert.equal(row?.hpLines, undefined, `${name}: the fill does not ride to the re-readers`)
  }
  // A different number beside a Max HP line is a real heal and stays one.
  assert.equal(maxHpFillLines(['Increase Max HP by 800', 'Increase Hitpoints by 300']).size, 0)
})

test('2 and 1: the suggested heal and damage sets for CLR / SHM at 50 hold none of them', () => {
  const heal = suggestSpellSet(REAL, ['CLR', 'SHM'], 50, { kind: 'heal', gems: 99 }).gems.map((g) => g.name)
  const dmg = suggestSpellSet(REAL, ['CLR', 'SHM'], 50, { kind: 'damage', gems: 99 }).gems.map((g) => g.name)
  for (const name of ['Form of the Bear', 'Blessing of Temperance']) assert.ok(!heal.includes(name), name)
  for (const name of ['Cannibalize', 'Cannibalize II', 'Banish Undead']) assert.ok(!dmg.includes(name), name)
  assert.ok(heal.length > 0 && dmg.length > 0)
})

// ── 6. A SPELL FOR ONE KIND OF CREATURE RANKS LAST ──────────────────────────────────────────────

test('6: the target types that name a kind of creature', () => {
  assert.equal(onlyHitsOf('Undead'), 'undead')
  assert.equal(onlyHitsOf('Summoned'), 'summoned')
  assert.equal(onlyHitsOf('Single'), undefined)
  assert.equal(onlyHitsOf(undefined), undefined)
})

test('6: Banish Undead is in the CLR / SHM DD table at 50, marked, after every spell that hits anything', () => {
  const combo = { resolved: ['CLR', 'SHM'] as never, candidates: [], ambiguous: false }
  for (const desc of [true, false]) {
    const sorts = { ...defaultSorts(), dd: { column: 'dps' as const, desc } }
    const dd = bestSpellsAt(REAL, combo, 50, { sorts }).tabs.dd.shown
    const at = dd.findIndex((r) => r.name === 'Banish Undead')
    assert.ok(at >= 0, 'still listed')
    assert.equal(dd[at].onlyHits, 'undead')
    const firstLimited = dd.findIndex((r) => r.onlyHits !== undefined)
    assert.ok(firstLimited > 0, 'a spell that hits anything is first')
    assert.ok(dd.slice(firstLimited).every((r) => r.onlyHits !== undefined), 'no general spell after a limited one')
  }
})

// ── 3 and 5. THE GENERATOR'S CORRECTIONS ────────────────────────────────────────────────────────

const LINES = build().file.classes as Record<string, { id: string; name: string; members: { name: string; level: number }[] }[]>
const membersOf = (cls: string, id: string): string[] =>
  (LINES[cls]?.find((l) => l.id === id)?.members ?? []).map((m) => `${m.name}@${String(m.level)}`)

test('the committed spellLines.json is exactly what the generator builds', () => {
  const committed = JSON.parse(readFileSync(new URL('../src/main/data/spellLines.json', import.meta.url), 'utf8')) as unknown
  assert.deepEqual(committed, build().file)
})

test('5: Blast of Cold and Garrison’s Mighty Mana Shock sit in their nuke lines, in level order', () => {
  assert.deepEqual(membersOf('WIZ', 'wiz-dd-cold').slice(0, 4), ['Frost Bolt@1', 'Shock of Frost@1', 'Blast of Cold@1', 'Shock of Ice@8'])
  assert.deepEqual(membersOf('WIZ', 'wiz-dd-magic').slice(1, 4), [
    'Lightning Bolt@16',
    "Garrison's Mighty Mana Shock@18",
    'Lightning Shock@37'
  ])
})

test('5: each added nuke out-damages the rung below it and is out-damaged by the rung above, at their gain levels', () => {
  const dmg = (name: string, level: number): number => spellMetricsAt(catalog(name), level)?.damage ?? 0
  assert.ok(dmg('Blast of Cold', 8) < dmg('Shock of Ice', 8))
  assert.ok(dmg('Lightning Bolt', 18) < dmg("Garrison's Mighty Mana Shock", 18))
  assert.ok(dmg("Garrison's Mighty Mana Shock", 37) < dmg('Lightning Shock', 37))
})

test('5: the shaman Cannibalize line names the catalog’s Cannibalize II, not the research’s McMerin’s Feast', () => {
  assert.deepEqual(membersOf('SHM', 'cannibalize'), ['Cannibalize@23', 'Cannibalize II@38', 'Cannibalize III@54', 'Cannibalize IV@58'])
  assert.equal(catalog('Cannibalize II').classes?.includes('Shaman - Level 38'), true)
})

test('3: Spirit of the Shrew is not a rung above Spirit of Wolf for any class (Shrew is 30% plus Ultravision)', () => {
  assert.deepEqual(membersOf('BST', 'bst-movement'), ['Spirit of Wolf@24'])
  assert.deepEqual(membersOf('BST', 'bst-shrew'), ['Spirit of the Shrew@39', 'Pack Shrew@44'])
  for (const [cls, lines] of Object.entries(LINES)) {
    for (const l of lines) {
      const names = l.members.map((m) => m.name)
      assert.ok(!(names.includes('Spirit of Wolf') && names.includes('Spirit of the Shrew')), `${cls} ${l.id}`)
    }
  }
})
