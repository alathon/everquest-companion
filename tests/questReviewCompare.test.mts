// A reading against the rules, field by field (scripts/sources/questReviewCompare.ts):
// agreement through order, article and text differences; each kind of real difference, and
// whether it is additive (no judge) or a contradiction (D18). Recorded, hand-written readings.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allAdditive, compareReading, rulesHash } from '../scripts/sources/questReviewCompare'
import type { Difference } from '../scripts/sources/questReviewCompare'
import type { ReadingFields } from '../scripts/sources/questReviewSchema'
import type { QuestDetail } from '../src/shared/quests/types'

const RULES: QuestDetail = {
  pageRev: 9,
  steps: [
    { id: 'a', order: 0, kind: 'give', text: 'Turn in 4x Drom\'s Champagne to Tykar Renlin', npc: 'Tykar Renlin', gives: [{ item: "Drom's Champagne", count: 4 }], receives: ['Bunker Cell #1'] },
    { id: 'b', order: 1, kind: 'kill', text: 'Kill Xicotl (to loot Glowing Sword Hilt)', npc: 'Xicotl', receives: ['Glowing Sword Hilt'] }
  ],
  handIns: [{ item: "Drom's Champagne", count: 4 }, { item: 'A Sealed Note' }],
  factionGates: [{ faction: 'Knights of Truth', standing: 'Warmly', text: 'warmly with Knights of Truth' }],
  prereqQuests: ["Fabian's Strings"]
}

function reading(): Required<Omit<ReadingFields, 'giverLoc' | 'sayLines'>> {
  return {
    steps: [
      { kind: 'give', text: 'Give four champagnes to Tykar', npc: 'tykar renlin', gives: [{ item: "drom's champagne", count: 4 }], receives: ['Bunker Cell #1'] },
      { kind: 'kill', text: 'Slay Xicotl in Mistmoore', npc: 'Xicotl', receives: ['The Glowing Sword Hilt'] }
    ],
    handIns: [{ item: 'Sealed Note' }, { item: "Drom's Champagne", count: 4 }],
    factionGates: [{ faction: 'Knights of Truth', standing: 'Warmly', text: 'Obtain warmly faction' }],
    prereqQuests: ["fabian's strings"]
  }
}

const one = (diffs: readonly Difference[]): Difference => {
  assert.equal(diffs.length, 1, diffs.map((d) => d.what).join('\n'))
  return diffs[0]
}

test('agrees despite order, casing, article and wording differences', () => {
  const c = compareReading(reading(), RULES)
  assert.deepEqual(c.differences, [])
  assert.deepEqual([...c.pairs], [[0, 0], [1, 1]])
})

test('a hand-in the rules lack is additive; one the reading drops is a contradiction', () => {
  const r = reading()
  r.handIns.push({ item: 'L.S. Pouch' })
  assert.deepEqual(one(compareReading(r, RULES).differences), { field: 'handIns', change: 'extra', additive: true, what: 'hand-in L.S. Pouch the rules lack' })
  const d = reading()
  d.handIns = [{ item: "Drom's Champagne", count: 4 }]
  const diff = one(compareReading(d, RULES).differences)
  assert.equal(diff.change, 'missing')
  assert.equal(diff.additive, false)
})

test('a different count contradicts; a count the rules lack adds', () => {
  const r = reading()
  r.handIns[1].count = 3
  assert.equal(one(compareReading(r, RULES).differences).additive, false)
  const s = reading()
  s.handIns[0].count = 2
  const d = one(compareReading(s, RULES).differences)
  assert.equal(d.change, 'different')
  assert.equal(d.additive, true)
})

test('a different NPC contradicts; an NPC the rules lack adds', () => {
  const r = reading()
  r.steps[1].npc = 'Sir Lucan D\'Lere'
  const diffs = compareReading(r, RULES).differences
  assert.ok(diffs.some((d) => /npc Sir Lucan/.test(d.what) && !d.additive), diffs.map((d) => d.what).join('\n'))
  const rules: QuestDetail = { ...RULES, steps: [{ ...RULES.steps![1], npc: undefined }] }
  const s = { steps: [{ kind: 'kill' as const, text: 'x', npc: 'Xicotl', receives: ['Glowing Sword Hilt'] }] }
  assert.equal(one(compareReading(s, rules).differences).additive, true)
})

test('an extra step adds; a dropped step contradicts unless it stated nothing', () => {
  const r = reading()
  r.steps.push({ kind: 'talk', text: 'Say ready', npc: 'Brother Hayle', say: 'I am ready' })
  assert.deepEqual(one(compareReading(r, RULES).differences).change, 'extra')
  assert.ok(allAdditive(compareReading(r, RULES)))
  const d = reading()
  d.steps.pop()
  assert.equal(one(compareReading(d, RULES).differences).additive, false)
  const bare: QuestDetail = { steps: [{ id: 'z', order: 0, kind: 'other', text: 'Read the walkthrough below.' }] }
  assert.equal(one(compareReading({ steps: [] }, bare).differences).additive, true)
})

test('a step that adds a yield still pairs with its rule step, not with a neighbour sharing an item', () => {
  const rules: QuestDetail = { steps: [{ id: 'x', order: 0, kind: 'give', npc: 'Olunea Miltin', gives: [{ item: 'Snapped Pole' }], text: 'Give Snapped Pole to Olunea Miltin' }] }
  const r: ReadingFields = {
    steps: [
      { kind: 'give', text: 'Hand the pouch to Lenka', npc: 'Lenka Stoutheart', gives: [{ item: 'L.S. Pouch' }], receives: ['Snapped Pole'] },
      { kind: 'give', text: 'Give the pole to Olunea', npc: 'Olunea Miltin', gives: [{ item: 'Snapped Pole' }], receives: ['Fishing Pole'] }
    ]
  }
  const c = compareReading(r, rules)
  assert.deepEqual([...c.pairs], [[1, 0]])
  assert.ok(allAdditive(c), c.differences.map((d) => d.what).join('\n'))
})

test('gates: added is additive, another standing contradicts', () => {
  const r = reading()
  r.factionGates.push({ faction: 'Priests of Life', standing: 'Warmly', text: 'warmly with Priests of Life' })
  assert.equal(one(compareReading(r, RULES).differences).additive, true)
  const s = reading()
  s.factionGates[0].standing = 'Amiable'
  assert.equal(one(compareReading(s, RULES).differences).additive, false)
})

test('prereqs, the giver position and step order', () => {
  const r = reading()
  r.prereqQuests = []
  assert.equal(one(compareReading(r, RULES).differences).field, 'prereqQuests')
  assert.equal(one(compareReading({ giverLoc: { y: 10, x: 20 } }, RULES).differences).additive, true)
  assert.equal(one(compareReading({ giverLoc: { y: 10, x: 20 } }, { giverLoc: { y: 300, x: 20 } }).differences).additive, false)
  const o = reading()
  o.steps.reverse()
  const d = one(compareReading(o, RULES).differences)
  assert.equal(d.change, 'order')
  assert.equal(d.additive, false)
})

test('an absent field is no claim', () => {
  assert.deepEqual(compareReading({}, RULES).differences, [])
  assert.deepEqual(compareReading({ handIns: RULES.handIns }, RULES).differences, [])
})

test('rulesHash: stable under key order, blind to the revisions, moved by content', () => {
  const a = rulesHash(RULES)
  const reordered = Object.fromEntries(Object.entries(RULES).reverse()) as QuestDetail
  assert.equal(rulesHash(reordered), a)
  assert.equal(rulesHash({ ...RULES, pageRev: 10, reviewRev: 3, pageId: 15206 }), a)
  const slim = { ...RULES, steps: RULES.steps?.map(({ id: _i, order: _o, ...s }) => ({ ...s, id: '', order: 0 })) }
  assert.equal(rulesHash(slim), a, "a step's derived id and order are not what the rules read")
  assert.notEqual(rulesHash({ ...RULES, prereqQuests: [] }), a)
  assert.match(a, /^[0-9a-f]{12}$/)
})

// ---- a step's faction changes and danger (plan D20) ---------------------------------------------

const FAC_RULES: QuestDetail = {
  steps: [
    { id: 'a', order: 0, kind: 'give', text: 'Give Bone Chips to Lashun', npc: 'Lashun Novashine', gives: [{ item: 'Bone Chips' }], factions: [{ faction: 'Priests of Life', up: true }] },
    { id: 'b', order: 1, kind: 'kill', text: 'Kill a gnoll', npc: 'a gnoll', factions: [{ faction: 'Sabertooths of Blackburrow', up: false, amount: -5, from: 'mob' }] }
  ]
}
const facReading = (): ReadingFields => ({
  steps: [
    { kind: 'give', text: 'Give Bone Chips to Lashun', npc: 'Lashun Novashine', gives: [{ item: 'Bone Chips' }] },
    { kind: 'kill', text: 'Kill a gnoll', npc: 'a gnoll' }
  ]
})

test("factions: a reading that states none makes no claim; a kill's hits from our mob data are no reading of the page", () => {
  assert.deepEqual(compareReading(facReading(), FAC_RULES).differences, [])
})

test('factions: a change or an amount the rules lack is additive; another direction or amount, or a dropped rule change, contradicts', () => {
  const add = facReading()
  add.steps![1].factions = [{ faction: 'Guards of Qeynos', up: true }]
  add.steps![0].factions = [{ faction: 'Priests of Life', up: true, amount: 5 }]
  const diffs = compareReading(add, FAC_RULES).differences
  assert.equal(diffs.length, 2, diffs.map((d) => d.what).join('\n'))
  assert.ok(allAdditive({ differences: diffs, pairs: new Map() }))
  const other = facReading()
  other.steps![0].factions = [{ faction: 'Priests of Life', up: false }]
  assert.equal(one(compareReading(other, FAC_RULES).differences).additive, false)
  const dropped = facReading()
  dropped.steps![0].factions = [{ faction: 'Bloodsabers', up: false }]
  const d = compareReading(dropped, FAC_RULES).differences
  assert.deepEqual(d.map((x) => x.additive).sort(), [false, true], 'adds Bloodsabers, drops Priests of Life')
})

test("factions: a run-together spelling (the reader's) and the pack's spelling with spaces are one faction", () => {
  const run = facReading()
  run.steps![0].factions = [{ faction: 'PriestsofLife', up: true }]
  run.factionGates = [{ faction: 'KnightsofTruth', standing: 'Warmly', text: 'warmly' }]
  const rules: QuestDetail = { ...FAC_RULES, factionGates: [{ faction: 'Knights of Truth', standing: 'Warmly', text: 'warmly with Knights of Truth' }] }
  assert.deepEqual(compareReading(run, rules).differences, [])
})

test('warn: one the rules lack is additive; other words for a warn the rules have are text, no difference', () => {
  const w = facReading()
  w.steps![1].warn = 'The gnoll will attack you'
  assert.equal(one(compareReading(w, FAC_RULES).differences).additive, true)
  const rules: QuestDetail = { steps: FAC_RULES.steps!.map((s) => (s.kind === 'kill' ? { ...s, warn: 'It will attack you' } : s)) }
  assert.deepEqual(compareReading(w, rules).differences, [])
})

test("rulesHash: a step's factions and warn are outside it (settled on the final steps whoever read them)", () => {
  const bare: QuestDetail = { steps: FAC_RULES.steps!.map(({ factions: _f, ...s }) => s) }
  assert.equal(rulesHash(FAC_RULES), rulesHash(bare))
  assert.equal(rulesHash({ steps: [{ ...bare.steps![0], warn: 'x' }, bare.steps![1]] }), rulesHash(bare))
})

test("zones: the zone table's names, so a reading's East Karana is the pack's Eastern Plains of Karana", () => {
  const rules: QuestDetail = { steps: [{ id: 'a', order: 0, kind: 'kill', text: 'Kill a griffon', npc: 'a griffon', zone: 'Eastern Plains of Karana' }] }
  const same: ReadingFields = { steps: [{ kind: 'kill', text: 'Kill a griffon', npc: 'a griffon', zone: 'East Karana' }] }
  assert.deepEqual(compareReading(same, rules).differences, [])
  const other: ReadingFields = { steps: [{ kind: 'kill', text: 'Kill a griffon', npc: 'a griffon', zone: 'Befallen' }] }
  assert.equal(compareReading(other, rules).differences.length, 1)
})
