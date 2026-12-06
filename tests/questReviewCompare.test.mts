// A reading against the rules, field by field (scripts/sources/questReviewCompare.ts):
// agreement through order, article and text differences; each kind of real difference, and
// whether it is additive (no judge) or a contradiction (D18); its weight on the bar (audit
// 2026-12-05 D: SERIOUS, FACT, MINOR). Recorded, hand-written readings.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allAdditive, compareReading, countedDiffs, hasSerious, rulesHash } from '../scripts/sources/questReviewCompare'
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
  assert.deepEqual(one(compareReading(r, RULES).differences), { field: 'handIns', change: 'extra', additive: true, severity: 'fact', rule: 'a hand-in no rule step carries', what: 'hand-in L.S. Pouch the rules lack' })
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

// ---- the bar (audit 2026-12-05 D) ---------------------------------------------------------------

const weights = (diffs: readonly Difference[]): string[] => diffs.map((d) => `${d.severity}: ${d.rule}`)

test('the bar: a hail to a known NPC, a step that only says where a handed item comes from and a warn that is no danger are MINOR; a hand-in the rules lack is SERIOUS', () => {
  const r = reading()
  r.steps.unshift({ kind: 'talk', text: 'Hail Tykar Renlin', npc: 'Tykar Renlin' }, { kind: 'buy', text: "Buy Drom's Champagne in the tavern", receives: ["Drom's Champagne"] })
  r.steps[3].warn = 'Xicotl stands in the far corner'
  const minor = compareReading(r, RULES)
  assert.deepEqual(weights(minor.differences), ['minor: a hail to a known NPC', 'minor: where a handed item comes from', 'minor: a warn'])
  assert.deepEqual(countedDiffs(minor), [], 'nothing the bar counts: no override, no judge')
  r.steps.push({ kind: 'give', text: 'Give the Sealed Note to Sir Lucan', npc: "Sir Lucan D'Lere", gives: [{ item: 'A Sealed Note' }] })
  assert.ok(hasSerious(compareReading(r, RULES)))
})

test('the bar: a talk to an NPC the rules never name or one that yields an item counts; so do words to say no rule line states, on any step', () => {
  const talk = (s: ReadingFields['steps']): string[] => weights(compareReading({ steps: [...reading().steps, ...(s ?? [])] }, RULES).differences)
  assert.deepEqual(talk([{ kind: 'talk', text: 'Hail Brother Hayle', npc: 'Brother Hayle' }]), ['serious: a talk the rules lack'])
  assert.deepEqual(talk([{ kind: 'talk', text: 'Hail Tykar', npc: 'Tykar Renlin', receives: ['A Sealed Note'] }]), ['serious: a talk the rules lack'])
  assert.deepEqual(talk([{ kind: 'talk', text: 'Say ready to Tykar', npc: 'Tykar Renlin', say: 'I am ready' }]), ['serious: words to say the rules lack'])
  assert.deepEqual(talk([{ kind: 'buy', text: 'Buy the champagne, saying the word', npc: 'Tykar Renlin', receives: ["Drom's Champagne"], say: 'champagne please' }]), ['serious: words to say the rules lack'], 'on any step, not only a talk')
  const said: QuestDetail = { ...RULES, sayLines: [{ npc: 'Tykar Renlin', say: 'I am ready' }] }
  assert.deepEqual(weights(compareReading({ steps: [...reading().steps, { kind: 'talk', text: 'Say ready', npc: 'Tykar Renlin', say: 'I am ready' }] }, said).differences), ['minor: a hail to a known NPC'], 'the say is a rule say line')
})

test("the bar: on a paired step a gate, say, faction hit, optional and a source NPC are FACT; coin, zone, another NPC and a handed item are SERIOUS", () => {
  const fact = reading()
  fact.steps[0].gate = { faction: 'Knights of Truth', standing: 'Warmly', text: 'warmly' }
  fact.steps[0].say = 'here you go'
  fact.steps[0].factions = [{ faction: 'Knights of Truth', up: true }]
  fact.steps[1].optional = true
  assert.deepEqual([...new Set(compareReading(fact, RULES).differences.map((d) => d.severity))], ['fact'])
  const src: QuestDetail = { steps: [{ id: 'g', order: 0, kind: 'get', text: 'Get a Glowing Sword Hilt', receives: ['Glowing Sword Hilt'] }] }
  assert.deepEqual(weights(compareReading({ steps: [{ kind: 'loot', text: 'Loot it from Xicotl', npc: 'Xicotl', receives: ['Glowing Sword Hilt'] }] }, src).differences), ['minor: a kind refined', 'fact: a source NPC'])
  const serious = reading()
  serious.steps[0].coin = '5 platinum'
  serious.steps[0].gives = [{ item: "Drom's Champagne", count: 2 }]
  serious.steps[1].zone = 'Befallen'
  serious.steps[1].npc = 'Sir Lucan'
  assert.deepEqual([...new Set(compareReading(serious, { ...RULES, steps: RULES.steps!.map((s, i) => (i === 1 ? { ...s, zone: 'Mistmoore Castle' } : s)) }).differences.map((d) => d.severity))], ['serious'])
})

test('the bar: a danger is FACT on a paired step (it rides there), SERIOUS on a step no rule step pairs with; a tip is MINOR', () => {
  const paired = reading()
  paired.steps[1].warn = 'Xicotl will attack you on sight'
  assert.deepEqual(weights(compareReading(paired, RULES).differences), ['fact: a danger'])
  const unpaired = reading()
  unpaired.steps.unshift({ kind: 'talk', text: 'Hail Tykar', npc: 'Tykar Renlin', warn: 'Tykar attacks anyone who hails him twice' })
  assert.deepEqual(weights(compareReading(unpaired, RULES).differences), ['serious: a danger the rules lack'])
  const tip = reading()
  tip.steps.unshift({ kind: 'talk', text: 'Hail Tykar', npc: 'Tykar Renlin', warn: 'Tykar stands by the docks' })
  assert.deepEqual(weights(compareReading(tip, RULES).differences), ['minor: a hail to a known NPC'])
})

test('the bar: a split, a merge and another order of gets are MINOR; acts in another order are SERIOUS', () => {
  const split = reading()
  split.steps.push({ kind: 'give', text: 'Give the first champagne to Tykar', npc: 'Tykar Renlin', gives: [{ item: "Drom's Champagne" }] })
  assert.deepEqual(weights(compareReading(split, RULES).differences), ['minor: a split of a rule step'])
  const hail: QuestDetail = { ...RULES, steps: [{ id: 't', order: 0, kind: 'talk', text: 'Hail Tykar Renlin', npc: 'Tykar Renlin' }, ...RULES.steps!] }
  assert.deepEqual(weights(compareReading(reading(), hail).differences), ['minor: merged into another step'])
  const gets: QuestDetail = { steps: [{ id: 'a', order: 0, kind: 'get', text: 'Get a hilt', receives: ['Glowing Sword Hilt'] }, { id: 'b', order: 1, kind: 'get', text: 'Get a note', receives: ['A Sealed Note'] }] }
  assert.deepEqual(weights(compareReading({ steps: [gets.steps![1], gets.steps![0]] }, gets).differences), ['minor: another order'])
  const acts = reading()
  acts.steps.reverse()
  assert.deepEqual(weights(compareReading(acts, RULES).differences), ['serious: acts in another order'])
})

test('the bar with no rule steps: a reading the no-step fallback draws is MINOR; two hand-ins, a combine, other items or counts are SERIOUS', () => {
  const page = { giver: 'Indaria', requiredItems: ['A Doll'] }
  const none: QuestDetail = {}
  const doll = (over: Partial<NonNullable<ReadingFields['steps']>[number]> = {}): NonNullable<ReadingFields['steps']>[number] => ({ kind: 'give', text: 'Give the doll to Indaria', npc: 'Indaria', gives: [{ item: 'A Doll' }], ...over })
  const drawn: ReadingFields = { steps: [{ kind: 'talk', text: 'Hail Indaria', npc: 'Indaria' }, { kind: 'loot', text: 'Loot A Doll from a shark', npc: 'a shark', receives: ['A Doll'] }, doll()], handIns: [{ item: 'A Doll' }] }
  assert.deepEqual(countedDiffs(compareReading(drawn, none, page)), [], 'the fallback already draws give A Doll to Indaria')
  assert.ok(hasSerious(compareReading(drawn, none)), 'without the giver the bar cannot see the fallback')
  assert.ok(hasSerious(compareReading({ steps: [doll(), doll({ text: 'Give another doll' })] }, none, page)), 'two hand-ins')
  assert.ok(hasSerious(compareReading({ steps: [{ kind: 'craft', text: 'Combine the doll', receives: ['A Doll'] }, doll()] }, none, page)), 'a combine')
  assert.ok(hasSerious(compareReading({ steps: [doll({ gives: [{ item: 'A Doll', count: 2 }] })] }, none, page)), 'another count')
  assert.ok(hasSerious(compareReading({ steps: [doll({ npc: 'a shark' })] }, none, page)), 'another NPC')
  assert.ok(hasSerious(compareReading({ steps: [{ kind: 'talk', text: 'Hail Indaria', npc: 'Indaria' }] }, none, page)), 'a hail only: the quest is no hand-in')
  const gated = doll({ gate: { standing: 'Dubious', text: 'does not work below dubious' } })
  assert.ok(hasSerious(compareReading({ steps: [gated] }, none, page)), 'a standing the fallback cannot draw')
  assert.deepEqual(countedDiffs(compareReading({ steps: [gated] }, { factionGates: [{ standing: 'Dubious', text: 'dubious' }] }, page)), [], 'unless the rules state it as a quest gate')
})

test('the bar: a hail or item source the page ties a task, a spawn or the only working source to is SERIOUS (questReviewNeeded.ts); with no wikitext MINOR', () => {
  const hail = { kind: 'talk' as const, text: 'Say ready to Tykar', npc: 'Tykar Renlin', say: 'I am ready' }
  const said: QuestDetail = { ...RULES, sayLines: [{ npc: 'Tykar Renlin', say: 'I am ready' }] }
  const read = { steps: [hail, ...reading().steps] }
  assert.deepEqual(weights(compareReading(read, said).differences), ['minor: a hail to a known NPC'])
  const task = "You say, 'I am ready'\n'''You have been assigned the task 'Champagne Run'.'''"
  assert.deepEqual(weights(compareReading(read, said, { wikitext: task }).differences), ['serious: a talk that assigns a task'])
  const source = { kind: 'buy' as const, text: "Buy Drom's Champagne from Tykar", npc: 'Tykar Renlin', receives: ["Drom's Champagne"] }
  const only = "Only Tykar Renlin's own champagne works: the tavern sells champagne that won't work for the quest."
  assert.deepEqual(weights(compareReading({ steps: [source, ...reading().steps] }, RULES, { wikitext: only }).differences), ['serious: the only source that works'])
  assert.deepEqual(weights(compareReading({ steps: [source, ...reading().steps] }, RULES, { wikitext: "Tykar Renlin's champagne is the best." }).differences), ['minor: where a handed item comes from'])
  // no rule steps: the fallback's one hand-in does not stand for a talk the page ties a spawn to (Grim's Tiger Revenge)
  const page = { giver: 'Grim Oakfist', requiredItems: ['Unusual Tiger Pelt'], wikitext: '* The three tigers spawn after you talk to Grim, so the easiest way to find these tigers is with a tracker.' }
  const grim: ReadingFields = { steps: [{ kind: 'talk', text: "Say 'I am a fellow monk' to Grim Oakfist", npc: 'Grim Oakfist', say: 'I am a fellow monk' }, { kind: 'kill', text: 'Kill Eenot', npc: 'Eenot', receives: ['Unusual Tiger Pelt'] }, { kind: 'give', text: 'Hand the pelt to Grim Oakfist', npc: 'Grim Oakfist', gives: [{ item: 'Unusual Tiger Pelt' }] }] }
  const { wikitext: _w, ...noText } = page
  const says: QuestDetail = { sayLines: [{ npc: 'Grim Oakfist', say: 'I am a fellow monk' }] }
  assert.deepEqual(countedDiffs(compareReading(grim, says, noText)), [], 'the fallback draws the hand-in; the say is a rule say line; the kill is MINOR')
  assert.ok(hasSerious(compareReading(grim, says, page)), 'the talk spawns the tigers: the reading keeps its steps')
})
