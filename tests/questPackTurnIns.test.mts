// The quest pack's second-pass rules (2026-12-02), each on the lines of the cached quest page that
// showed the fault, quoted here so a wiki refresh cannot turn the test red: one NPC per step, counts
// that stay in their part, a list read once, set pages, hand-ins stated in a note or in plain names,
// gates written as sentences. Wiki text, not game log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checklistLines } from '../scripts/sources/questChecklist'
import { cellNpcs } from '../scripts/sources/questDetail'
import { speechHandIns } from '../scripts/sources/questHandIns'
import { prosePrereqs } from '../scripts/sources/questInfo'
import { buildQuestNames } from '../scripts/sources/questNames'
import { knownClass } from '../scripts/sources/questNpcPack'
import { proseFactionGates, strictestGates } from '../scripts/sources/questProseGate'
import { stepsFromChecklist } from '../scripts/sources/questSteps'
import type { StepSeeds, StepsResult } from '../scripts/sources/questSteps'
import { summedHandIns } from '../scripts/sources/questTurnIn'
import { proseHandIns, statedHandIns, stepsFromWalkthrough } from '../scripts/sources/questWalkthrough'
import type { QuestStep } from '../src/shared/quests/types'

const ITEMS = [
  'Banded Boots', 'Banded Bracer', 'Banded Sleeves', 'Sapphire', 'Opal', "Traitor's Heart", 'Diseased Tongue', "Hierophant's Knife",
  'Gray Colored Ice', 'Pondfish Spine', 'Pot', 'Spine Poison Extract', 'Fire Emerald', 'Trooper Scale Boots', 'Trooper Scale Bracers',
  'Trooper Scale Vambraces', "Rowyl's Circlet of Nature", "Rowyl's Chestguard of Nature", 'Eroded Leather Cap', 'Crushed Onyx Sapphire',
  'Eroded Leather Tunic', 'Black Marble', 'Chestplate of the Constant', 'Bracers of the Reverent', 'Galvanized Platinum Bar',
  'Enchanted Platinum Bar', 'Icon of the Constant', 'Icon of the Reverent', "Lianna's Flute", 'Star Ruby', 'Griffon Feathers',
  'Broom of Trilon', 'Silver Disc', 'Spiroc Feathers', 'Black Silk Cape', 'Cloak of Spiroc Feathers', 'Tome of Instruction',
  'Gkzzallk in a Box', 'Inert Potion', "Section of Lodizal's Shell", 'Black Sapphire', 'Ruby', 'Curscale Buckler', 'Full Partisan Pack',
  'Partisan Pack', 'Ghoulbane', 'Decrepit Sheath', 'Burning Soul of the Pious', 'Wooden Heart', 'Onyxbrand', 'Dragon Crafted Urn',
  'Flawless Diamond', 'Blackened Diamond', 'Crown of Elemental Mastery', 'Worn Coldain Tome', 'Cyclops Toes'
]
const MOBS: [string, string[]?, string[]?][] = [
  ['Xlixinar Arcut'], ['Drixiv Arcut'], ['Arch Duke Xog'], ['Prime Hierophant Vek'], ['an Iksar prisoner'], ['Pit Fighter Dob'],
  ['Cobi Frostbeard', ['Thurgadin'], ['Coldain']], ['Gavel the Temperant'], ['Genni'], ['Lianna', ['Rathe Mountains']], ['Vira'],
  ['Jzil GSix'], ['Gkzzallk'], ['Kazen Fecae'], ['Serna Tasknon'], ['Tonmerk Plorsin'], ['Lodizal'], ['Niblek'], ['Drill Master Dal'],
  ['Duriek Bloodpool'], ['Brother Hayle', ['Splitpaw Lair']], ['a treant'], ['Jyle Windshot'], ['Oglard', ['Skyshrine']],
  ['a translucent dragon', ['Dragon Necropolis']], ['Loremaster Sarl'], ['Shazda Asad'], ['Storm Guard Captain', [], ['Storm Guard', 'Deepwater Knights', 'Priests of Mischief']]
]
const NAMES = buildQuestNames({
  itemTitles: ITEMS.map((i) => i.toLowerCase()),
  items: {},
  mobs: MOBS.map(([page, zones, factions]) => ({ page, name: page, zones: zones ?? [], factions: factions ?? [] })),
  redirects: [],
  questPages: ['rat patrol', 'series c black boxes']
})

function read(checklist: string, seeds: Partial<StepSeeds> = {}): StepsResult {
  return stepsFromChecklist(checklistLines(checklist), { names: NAMES, npcs: [], ...seeds })
}
const needs = (list: { item: string; count?: number }[] | undefined): string[] =>
  (list ?? []).map((n) => (n.count === undefined ? n.item : `${String(n.count)}x ${n.item}`))
const one = (steps: readonly QuestStep[], text: RegExp): QuestStep => {
  const step = steps.find((s) => text.test(s.text))
  assert.ok(step, `a step matching ${String(text)}`)
  return step
}

const TROOPER = [
  '{{CheckboxList}}',
  "'''Bracers'''",
  '*Acquire 2x [[Sapphire]]',
  "*Kill [[an Iksar prisoner]] (28) and loot his [[Traitor's Heart]]",
  "*Give [[Arch Duke Xog]] the Traitor's Heart and 2 sapphires (unstacked) to receive his recommendation.",
  '*Acquire [[Banded Bracer]]',
  '*Give Drixiv the Banded Bracer and recommendation.',
  "'''Vambraces'''",
  '*Acquire a [[Sapphire]]',
  '*Acquire an [[Opal]]',
  "*Ask Xlixinar 'What vambraces?' to receive a note (item name?)",
  "*Give [[Prime Hierophant Vek]] the note to receive [[Hierophant's Knife]]",
  '*Kill [[Pit Fighter Dob]] (33) for his [[Diseased Tongue]]',
  '*Give [[Prime Hierophant Vek]] the tongue, opal, sapphire, and knife to receive his recommendation.',
  '*Acquire [[Banded Sleeves]]',
  '*Give Xlixinar the Banded Sleeves and recommendation.',
  '{{End}}'
].join('\n')

test('Trooper Scale Armor: a giver cell that lists two NPCs seeds two names, and a step names one of them', () => {
  const givers = cellNpcs('Xlixinar Arcut, Drixiv Arcut', (n) => NAMES.isNpc(n))
  assert.deepEqual(givers, ['Xlixinar Arcut', 'Drixiv Arcut'])
  assert.deepEqual(cellNpcs('Jemoz Lerkarson (loc: 59, 350, -27.81)', () => false), ['Jemoz Lerkarson'])
  assert.deepEqual(cellNpcs('Various', () => false), [])
  const { steps } = read(TROOPER, { npcs: givers, givers, rewards: ['Trooper Scale Bracers', 'Trooper Scale Vambraces'] })
  assert.equal(one(steps, /^Give Drixiv/).npc, 'Drixiv Arcut')
  assert.equal(one(steps, /^Ask Xlixinar/).npc, 'Xlixinar Arcut')
  assert.ok(steps.every((s) => !(s.npc ?? '').includes(',')))
})

test('Trooper Scale Armor: a count belongs to the part that stated it', () => {
  const { steps } = read(TROOPER, { npcs: ['Xlixinar Arcut', 'Drixiv Arcut'] })
  assert.deepEqual(needs(one(steps, /Traitor's Heart and 2 sapphires/).gives), ["Traitor's Heart", '2x Sapphire'])
  assert.deepEqual(needs(one(steps, /tongue, opal, sapphire, and knife/).gives), ['Diseased Tongue', 'Opal', 'Sapphire', "Hierophant's Knife"])
})

test('Trooper Scale Armor: a set page: the last hand-in of a part named for a piece yields the piece, and hand-ins add up over the parts', () => {
  const givers = ['Xlixinar Arcut', 'Drixiv Arcut']
  const r = read(TROOPER, { npcs: givers, givers, rewards: ['Trooper Scale Bracers', 'Trooper Scale Vambraces'] })
  assert.equal(r.setPage, true)
  assert.deepEqual(one(r.steps, /^Give Drixiv/).receives, ['Trooper Scale Bracers'])
  assert.deepEqual(one(r.steps, /^Give Xlixinar/).receives, ['Trooper Scale Vambraces'])
  assert.equal(summedHandIns(r.steps).find((h) => h.item === 'Sapphire')?.count, 3)
})

test('Trooper Scale Armor: a list that only repeats what one part above named is not read a second time', () => {
  const page = [
    '{{CheckboxList}}',
    "'''Pauldron'''",
    '*Bake (Trivial 21) the following to receive a [[Spine Poison Extract]]:',
    '**[[Gray Colored Ice]] - Ground spawn - Frontier Mountains',
    '**2x [[Pondfish Spine|Pondfish Spines]] (unstacked)',
    '**[[Pot]] (Blacksmithing or Pottery)',
    '{{End}}',
    '=Long Walkthrough=',
    '{{CheckboxList}}',
    '* [[Gray Colored Ice]] (Ground spawn - Frontier Mountains)',
    '* 2 [[Pondfish Spine|Pondfish Spines]]',
    '* [[Pot]] (Blacksmithing or Pottery)',
    '* Craft [[Spine Poison Extract]] (Baking - Trivial 21)',
    '{{End}}'
  ].join('\n')
  const r = read(page)
  assert.equal(r.steps.filter((s) => (s.needs ?? []).some((n) => n.item === 'Gray Colored Ice')).length, 1)
  assert.equal(r.checklist.length, 4)
})

test('Druid Thurgadin Armor Quests: each piece ends in one hand-in to the NPC and zone the lead-in names', () => {
  const page = [
    '== Checklist ==',
    'Turn-ins to [[Cobi Frostbeard]] in [[Thurgadin]].{{CheckboxList}}',
    "*[[Rowyl's Circlet of Nature]]",
    ':*[[Eroded Leather Cap]]',
    ':*3x [[Crushed Onyx Sapphire]]',
    "*[[Rowyl's Chestguard of Nature]]",
    ':*[[Eroded Leather Tunic]]',
    ':*3x [[Black Marble]]',
    '{{End}}'
  ].join('\n')
  const r = read(page, { rewards: ["Rowyl's Circlet of Nature", "Rowyl's Chestguard of Nature"] })
  const gives = r.steps.filter((s) => s.kind === 'give')
  assert.deepEqual(gives.map((s) => [s.part, s.npc, s.zone, needs(s.gives), s.receives]), [
    ["Rowyl's Circlet of Nature", 'Cobi Frostbeard', 'Thurgadin', ['Eroded Leather Cap', '3x Crushed Onyx Sapphire'], ["Rowyl's Circlet of Nature"]],
    ["Rowyl's Chestguard of Nature", 'Cobi Frostbeard', 'Thurgadin', ['Eroded Leather Tunic', '3x Black Marble'], ["Rowyl's Chestguard of Nature"]]
  ])
  // Each hand-in closes its own part, and its text is written here, not taken from the page.
  assert.deepEqual(r.steps.map((s) => s.kind), ['get', 'get', 'give', 'get', 'get', 'give'])
  assert.deepEqual(r.steps.map((s) => s.order), [0, 1, 2, 3, 4, 5])
  assert.equal(r.setPage, true)
  assert.deepEqual(r.turnIns, [])
})

test('Armor of the Priest Quests: an item had by a hand-in of its own; the piece takes the item, and counts add up', () => {
  const page = [
    '===Greaves of the Penitent===',
    'Turn the following in to [[Blaize the Radiant]]{{CheckboxList}}',
    '* [[Icon of the Penitent]]',
    '==[[Gavel the Temperant]]==',
    '===Chestplate of the Constant===',
    'Turn the following in to [[Gavel the Temperant]]{{CheckboxList}}',
    '* 2x [[Galvanized Platinum Bar]] (Give 1 [[Enchanted Platinum Bar]] to [[Genni]] for each bar needed.)',
    '* [[Icon of the Constant]] (Drops off of Sludge Dankmire.)',
    '===Bracers of the Reverent===',
    'Turn the following in to [[Gavel the Temperant]]',
    '* 2x [[Enchanted Platinum Bar]]',
    "* [[Icon of the Reverent]] (Give [[Lianna's Flute]] to [[Lianna]] in the [[Rathe Mountains]] (3989.64, 1477.37 ) in order to receive the Icon of the Reverent.)"
  ].join('\n')
  const r = read(page, { rewards: ['Chestplate of the Constant', 'Bracers of the Reverent'] })
  const genni = one(r.steps, /^2x Galvanized/)
  assert.deepEqual([genni.kind, genni.npc, needs(genni.gives), genni.receives], ['give', 'Genni', ['2x Enchanted Platinum Bar'], ['Galvanized Platinum Bar']])
  const lianna = one(r.steps, /^Icon of the Reverent/)
  assert.deepEqual([lianna.npc, lianna.zone, needs(lianna.gives), lianna.receives], ['Lianna', 'Rathe Mountains', ["Lianna's Flute"], ['Icon of the Reverent']])
  assert.deepEqual(lianna.loc, { y: 3989.64, x: 1477.37 })
  const chest = one(r.steps, /^Give 2x Galvanized/)
  assert.deepEqual([chest.npc, needs(chest.gives), chest.receives], ['Gavel the Temperant', ['2x Galvanized Platinum Bar', 'Icon of the Constant'], ['Chestplate of the Constant']])
  // Two bars to Genni and two more to Gavel: four, not the highest single count.
  assert.equal(summedHandIns(r.steps).find((h) => h.item === 'Enchanted Platinum Bar')?.count, 4)
})

test("Broom Of Trilon Quest: `She wants the following four items` is a hand-in to the giver for the quest's one reward; a list left partly unread makes none", () => {
  const page = (last: string): string =>
    [
      "'''She wants the following four items:'''",
      '{{CheckboxList}}',
      '* A [[Star Ruby]] may be purchased from a jewelry merchant',
      '* [[Griffon Feathers]] drop from various griffins around the world.',
      '* [[Cyclops Toes]] drop from various cyclops around the world.',
      last,
      '{{End}}'
    ].join('\n')
  const seeds = { npcs: ['Vira'], giver: 'Vira', rewards: ['Broom of Trilon'] }
  const whole = read(page('* [[Fire Emerald]]'), seeds)
  const give = whole.steps.at(-1)
  assert.deepEqual([give?.kind, give?.npc, needs(give?.gives), give?.receives], ['give', 'Vira', ['Star Ruby', 'Griffon Feathers', 'Cyclops Toes', 'Fire Emerald'], ['Broom of Trilon']])
  const partial = read(page('* a scroll of something no page names'), seeds)
  assert.ok(partial.steps.every((s) => s.kind !== 'give'))
  assert.deepEqual(needs(partial.turnIns), ['Star Ruby', 'Griffon Feathers', 'Cyclops Toes'])
})

test("Cromil's Remains: the hand-in that earns the quest is an earlier quest's, not a step of this one", () => {
  const line = 'This quest is sometimes given to you after you return 4 [[Fire Emerald]] to [[Vira]] in the guild hall, if you have a high enough faction.'
  const seeds = { names: NAMES, npcs: ['Vira'] }
  assert.deepEqual(stepsFromWalkthrough(line, seeds), [])
  assert.deepEqual(proseHandIns(line, seeds), [])
  assert.deepEqual(needs(proseHandIns('Return 4 [[Fire Emerald]] to [[Vira]].', seeds)), ['4x Fire Emerald'])
})

test("Shaman Skull Quests: a `;You say, '...'` line is a say line, not the name of a part", () => {
  const page = [";You say, 'I am the chosen savior'", 'Give [[Onyxbrand]] to [[Oglard]].', ';The Second Skull', "'''Hand [[Vira]] the [[Star Ruby]].'''"].join('\n\n')
  const steps = stepsFromWalkthrough(page, { names: NAMES, npcs: [] })
  assert.deepEqual(steps.map((s) => [s.part, s.npc]), [[undefined, 'Oglard'], ['The Second Skull', 'Vira']])
})

test('a sentence right under a list that says it is all handed in closes the list with a hand-in', () => {
  const page = ['{{CheckboxList}}', '* [[Star Ruby]]', '* [[Griffon Feathers]]', '{{End}}', '', "'''Hand in all the items to receive your reward.'''"].join('\n')
  const seeds = { npcs: ['Vira'], giver: 'Vira', rewards: ['Broom of Trilon'] }
  const give = read(page, seeds).steps.at(-1)
  assert.deepEqual([give?.kind, give?.npc, needs(give?.gives), give?.receives], ['give', 'Vira', ['Star Ruby', 'Griffon Feathers'], ['Broom of Trilon']])
  // A count that does not match what the list named makes no hand-in: the list was not read whole.
  assert.ok(read(page.replace('all the items', 'all four items'), seeds).steps.every((s) => s.kind !== 'give'))
  // A checklist with no hand-in of its own takes the page's sentence for its hand-ins (questHandIns.ts).
})

test('Necromancer Epic Quest: "the items" are the section\'s own, and an item of the page spelled out with no link is that item', () => {
  const page = [
    '{{CheckboxList}}',
    '=== Gzallk in a Box ===',
    '* Kill mobs for the [[Silver Disc]]',
    '* Kill more for the [[Spiroc Feathers]]',
    '* Kill the keeper for the [[Black Silk Cape]]',
    ':* Give the items to [[Jzil GSix]] for the [[Cloak of Spiroc Feathers]]',
    ':* Give the Prepared Regents Box to Kazen for the Tome of Instruction',
    ':* Give the Tome of Instruction to [[Gkzzallk]] for [[Gkzzallk in a Box]] -- see the note below.',
    '* OR Kill [[Kazen Fecae]] (see his page)',
    "*** ''Note: If you are in a group, the box is linked to whoever turns in.''",
    '{{End}}'
  ].join('\n')
  const { steps, checklist } = read(page, { npcs: ['Kazen Fecae'], items: ['Tome of Instruction', 'Gkzzallk in a Box'] })
  assert.deepEqual(needs(one(steps, /^Give the items/).gives), ['Silver Disc', 'Spiroc Feathers', 'Black Silk Cape'])
  assert.deepEqual(one(steps, /^Give the Prepared/).receives, ['Tome of Instruction'])
  assert.deepEqual(needs(one(steps, /^Give the Tome/).gives), ['Tome of Instruction'])
  // An "OR" line is another way, not a step of the chain; a note is no step at all but stays in the checklist.
  const or = one(steps, /^OR Kill/)
  assert.deepEqual([or.kind, or.npc, or.optional], ['kill', 'Kazen Fecae', true])
  assert.ok(steps.every((s) => !/^Note:/.test(s.text)))
  assert.ok(checklist.some(([, text]) => /^Note:/.test(text)))
})

test('Shadow Knight Epic Quest: a line that goes on to a hand-in is a hand-in with its gate; a standing said in brackets is no faction step', () => {
  const sk =
    '* Go to Duriek. Open trade window, click Hide and make sure you con INDIFFERENT STATUS (Hiding is not needed if you have better faction). SUPER IMPORTANT! DO NOT HAND IN ITEMS W/O indifferent status or better. Give the [[Ghoulbane]] and the [[Decrepit Sheath]]'
  const shaman = '* Collect 6 reports from the City of Mist for booklet. (turn in is KINDLY or better)'
  const { steps } = read(['{{CheckboxList}}', sk, shaman, '{{End}}'].join('\n'), { npcs: ['Duriek Bloodpool'] })
  assert.deepEqual([steps[0].kind, steps[0].npc, needs(steps[0].gives), steps[0].gate?.standing], ['give', 'Duriek Bloodpool', ['Ghoulbane', 'Decrepit Sheath'], 'Indifferent'])
  assert.deepEqual([steps[1].kind, steps[1].gate?.standing], ['other', 'Kindly'])
})

test("The Torrid Corruptor: a title's item is what the last kill under it yields; a kill that names nobody is a loot", () => {
  const page = [
    '{{CheckboxList}}',
    '* Get the [[Burning Soul of the Pious]]',
    '** Find [[Brother Hayle]] in the [[Splitpaw Lair]] prison area',
    '** Kill Hayle for the Soul',
    '* Kill mobs on the 7th island. Loot the [[Crown of Elemental Mastery]].',
    '{{End}}'
  ].join('\n')
  const { steps } = read(page)
  const kill = one(steps, /^Kill Hayle/)
  assert.deepEqual([kill.kind, kill.npc, kill.receives], ['kill', 'Brother Hayle', ['Burning Soul of the Pious']])
  assert.ok(steps.every((s) => s.kind !== 'get'))
  assert.ok(steps.every((s) => s.kind !== 'kill' || s.npc !== undefined))
  assert.deepEqual([steps.at(-1)?.kind, steps.at(-1)?.receives], ['loot', ['Crown of Elemental Mastery']])
})

test('The Spirit of Garzicor: `Zone: Hail X, hand him Y` is a hand-in to X in that zone; `Return to X` keeps who', () => {
  const page = [
    '{{CheckboxList}}',
    '* Thurgadin: Hail [[Loremaster Sarl]], start dialogue then meet him in library, and hand him 50pp to receive [[Worn Coldain Tome]]',
    '* Skyshrine: Hail Oglard, hand him Onyxbrand to receive [[Dragon Crafted Urn]] (2-slot container)',
    '* Dragon Necropolis: Hail a translucent dragon (v1), hand him [[Flawless Diamond]] to receive [[Blackened Diamond]]',
    '* Return to Shazda Asad',
    '{{End}}'
  ].join('\n')
  const { steps } = read(page, { npcs: ['Shazda Asad'], items: ['Onyxbrand'] })
  assert.deepEqual([steps[0].kind, steps[0].npc, steps[0].zone, steps[0].coin, steps[0].receives], ['give', 'Loremaster Sarl', 'Thurgadin', '50 platinum', ['Worn Coldain Tome']])
  assert.deepEqual([steps[1].npc, steps[1].zone, needs(steps[1].gives), steps[1].receives], ['Oglard', 'Skyshrine', ['Onyxbrand'], ['Dragon Crafted Urn']])
  assert.deepEqual([steps[2].npc, steps[2].zone, needs(steps[2].gives)], ['a translucent dragon', 'Dragon Necropolis', ['Flawless Diamond']])
  assert.deepEqual([steps[3].kind, steps[3].npc], ['travel', 'Shazda Asad'])
})

test('walkthrough: a bold line is read sentence by sentence; "her" is the NPC the line named, and "bring it back" names nobody', () => {
  const tonmerk = [
    "'''You receive a flask of [[Inert Potion]].'''",
    "'''Travel to the Temple of Marr in North Freeport. [[Serna Tasknon]] is located at (50,352,59) (at the top of the tower). Give her the Inert Potion.'''"
  ].join('\n\n')
  const steps = stepsFromWalkthrough(tonmerk, { names: NAMES, npcs: ['Tonmerk Plorsin'] })
  assert.deepEqual(steps.map((s) => [s.kind, s.npc, needs(s.gives)]), [['give', 'Serna Tasknon', ['Inert Potion']]])

  const lodizal = "'''A [[Section of Lodizal's Shell]] drops from [[Lodizal]] in the Iceclad Ocean. Bring it back along with the 10,000 <u>gold</u> pieces.'''"
  assert.ok(stepsFromWalkthrough(lodizal, { names: NAMES, npcs: [] }).every((s) => s.kind !== 'give'))

  // Both things, or no step: a hand-in written here must not be less than the page asks for.
  const niblek = "'''Hand Niblek a ruby and a black sapphire.'''"
  const both = stepsFromWalkthrough(niblek, { names: NAMES, npcs: ['Niblek'], items: ['Black Sapphire', 'Ruby'] })
  assert.deepEqual(both.map((s) => needs(s.gives)), [['Ruby', 'Black Sapphire']])
  assert.deepEqual(stepsFromWalkthrough(niblek, { names: NAMES, npcs: ['Niblek'], items: ['Black Sapphire'] }), [])
})

test('Curscale Shield: the reward a hand-in is for is not handed in, and a name inside a longer name is not asked for', () => {
  const line =
    "'''You need [[Goblin Scout Beads]] and 3 x [[Bone Chips]].  Combine them in the pack to craft a [[Full Partisan Pack]].  Give this back to Dal for your reward, a [[Curscale Buckler]].'''"
  assert.ok(proseHandIns(line, { names: NAMES, npcs: ['Drill Master Dal'] }).every((h) => h.item !== 'Curscale Buckler'))
  const speech = ": Drill Master Dal says 'Fill the pack and return the full partisan pack to me.'"
  assert.deepEqual(speechHandIns(speech, ['Partisan Pack', 'Full Partisan Pack']), [{ item: 'Full Partisan Pack' }])
})

test('stepsPartial: the hand-ins a walkthrough states are counted once per set of things linked', () => {
  const page = [
    "'''You give the note to [[Arch Duke Xog]]'''",
    ": Arch Duke Xog says 'Bring me the heart.'",
    "'''He drops a [[Traitor's Heart]] which you hand in along with 2 [[Sapphire]]s to [[Arch Duke Xog]].'''",
    "'''You give Drixiv Arcut a [[Banded Bracer]] and the recommendation.'''",
    "'''You give Drixiv Arcut a [[Banded Bracer]] and the recommendation.'''",
    'You offered 1 Emissary Head to Shazda Asad.',
    'Some prose that says to give nothing to nobody in particular.'
  ].join('\n\n')
  assert.equal(statedHandIns(page), 4)
})

test('faction gates written as sentences: the standing, the faction when the sentence names one, and the stricter of two', () => {
  const isFaction = (name: string): boolean => NAMES.isFaction(name)
  const page = [
    'KINDLY or higher faction is required with Coldain for all Thurgadin armor quests.',
    'You must have Amiable faction to complete this quest.',
    "'''Requires Amiable faction with [[Priests of Mischief]].'''",
    'A faction level of at least Indifferent is sufficient for the turn in.',
    'Faction Required: Storm Guard (Min: Amiable)',
    ": Cobi Frostbeard says 'You must have warmly faction with us, friend.'",
    'High amiable/kindly faction required for Erdarf to talk to you.',
    'Requires Higher than Indifferent faction.',
    '* Your faction standing with [[Coldain]] got better.'
  ].join('\n\n')
  const gates = proseFactionGates(page, isFaction, new Set())
  assert.deepEqual(gates.map((g) => [g.standing, g.faction]), [
    ['Kindly', 'Coldain'],
    ['Amiable', undefined],
    ['Amiable', 'Priests of Mischief'],
    ['Indifferent', undefined],
    ['Amiable', 'Storm Guard']
  ])
  // The Fiery Avenger says Warmly in one place and "Amiable ... is enough" in another: the stricter stands.
  const fiery = proseFactionGates('Confirmed on 9/2: Amiable with Deepwater Knights is enough.', isFaction, new Set())
  const both = strictestGates([...fiery, { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly Faction Needed' }])
  assert.deepEqual([both.gates.map((g) => g.standing), both.disagrees], [['Warmly'], true])
  // A sentence that is a checklist line is its step's gate, not the quest's.
  assert.deepEqual(proseFactionGates('* Warmly Faction Needed', isFaction, new Set(['Warmly Faction Needed'])), [])
})

test('"This quest follows [[X]]" names the quest to do first', () => {
  assert.deepEqual(prosePrereqs('This quest follows [[Rat Patrol]] and is given by the same gnome.'), ['Rat Patrol'])
  assert.deepEqual(prosePrereqs('This quest is one of two which follows [[Series C Black Boxes]].'), ['Series C Black Boxes'])
  assert.deepEqual(prosePrereqs('The guard follows [[Rat Patrol]] around the pond.'), [])
})

test('an NPC class is a class or a role; a cell that carries a link is dropped', () => {
  assert.equal(knownClass('GM Shadow Knight'), 'GM Shadow Knight')
  assert.equal(knownClass('Necromancer, Shadow Knight, Cleric'), 'Necromancer, Shadow Knight, Cleric')
  assert.equal(knownClass('Merchant[https://web.archive.org/web/2001/http://example.invalid'), undefined)
  assert.equal(knownClass(undefined), undefined)
})
