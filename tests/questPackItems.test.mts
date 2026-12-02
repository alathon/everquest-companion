// The quest pack's item and NPC indexes (scripts/sources/questItemWhere.ts, questItemPack.ts,
// questNpcPack.ts): the two item-page parsers on verbatim wikitext, and one committed record per
// source kind. Wiki text, not game log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groundSpawnOf, parseSoldBy, fromTuple, toTuple } from '../scripts/sources/questItemWhere'
import { MAX_ROWS, REWARD_ROWS } from '../scripts/sources/questItemPack'
import { buildQuestNpcs, listedNames } from '../scripts/sources/questNpcPack'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import { QUEST_ITEM_SOURCE_ORDER } from '../src/shared/quests/types'
import type { QuestItemIndex, QuestItemSourceKind, QuestNpcIndex } from '../src/shared/quests/types'
import { questItemKinds, questItemTags } from '../src/shared/quests/questItemTags'
import type { MobEntry } from '../src/shared/mobTypes'

const ITEMS = questItemsJson as unknown as QuestItemIndex
const NPCS = questNpcsJson as unknown as QuestNpcIndex

const rowsOf = (item: string, kind: QuestItemSourceKind): QuestItemIndex[string]['sources'] =>
  (ITEMS[item]?.sources ?? []).filter((s) => s.kind === kind)

test("|soldby: the template's rows as vendor, zone label and /loc; a bare vendor bullet; prose is not read", () => {
  const block = `
{{ItemWhereTable|
{{ItemWhereRow   | [[Freeport|East Freeport]]        | [[Henna Treghost]]            |               | (-246, -874) }}
{{ItemWhereRowVel| [[Crystal Caverns]]               | [[Praps Gemshard]]            | by the forge  | (-250, 370, -424) }}
{{ItemWhereRow   | [[Freeport|East Freeport]]        | [[Henna Treghost]]            |               | (-246, -874) }}
}}
* [[Klok Scaleroot]]
Zatok in Grobb at Gunthak's Belch - Loc: 154, -280
`
  const rows = parseSoldBy(block)
  assert.deepEqual(rows, [
    { vendor: 'Henna Treghost', zone: 'East Freeport', loc: { y: -246, x: -874 } },
    { vendor: 'Praps Gemshard', zone: 'Crystal Caverns', area: 'by the forge', loc: { y: -250, x: 370, z: -424 } },
    { vendor: 'Klok Scaleroot' }
  ])
  assert.deepEqual(rows.map((r) => fromTuple(toTuple(r))), rows)
})

test('a ground spawn is read from the page\'s own drop list or notes, not from a line about another item', () => {
  const page = (fields: string): string => `<onlyinclude>{{Itempage\n${fields}\n}}</onlyinclude>`
  assert.deepEqual(groundSpawnOf(page('|dropsfrom = \n* Ground Spawn\n'), 'Reddish Crystal'), { text: 'Ground Spawn' })
  assert.deepEqual(groundSpawnOf(page("|notes       = Ground spawn in [[Karnor's Castle]]. LOC: (+34, -671)."), "Rile's Shattered Blade"), {
    text: "Ground spawn in Karnor's Castle.",
    links: ["Karnor's Castle"]
  })
  const loc = groundSpawnOf(page('|notes = Ground spawn found on the river bottom appears as a bag at (+1405, -4570, -190)'), 'Barbarian Femur')
  assert.deepEqual(loc?.loc, { y: 1405, x: -4570, z: -190 })
  // An ingredient row's tag is about the ingredient; another item's sentence is about that item.
  assert.equal(groundSpawnOf(page('|playercrafted = \n* [[Brewing]]\n:: {{SmIcon|966}} 1 x [[Gray Colored Ice]] - Ground Spawn'), 'Spine Poison Extract'), undefined)
  assert.equal(groundSpawnOf(page("|notes = [[Turgan's Note]] is a ground spawn in [[Kithicor Woods]]."), 'Icon of the Reliant'), undefined)
  assert.equal(groundSpawnOf(page('|notes = Put in the [[Harpsichord String]] (ground spawns in the castle) and click Combine.'), 'Nektropos Library Key'), undefined)
})

test('one committed item per source kind, as the pages state it', () => {
  // crafted: the recipe, with its container and trivial
  assert.deepEqual(rowsOf('Bog Juice', 'crafted'), [{ kind: 'crafted', from: 'Brewing', detail: 'trivial 21' }])
  assert.equal(ITEMS['Bog Juice'].recipe?.container, 'Brewing Barrel')
  assert.ok((ITEMS['Bog Juice'].recipe?.ingredients ?? []).some((i) => i.item === 'Snake Scales'))
  // purchased: the item page's vendor rows
  const henna = rowsOf("Drom's Champagne", 'purchased').find((r) => r.from === 'Henna Treghost')
  assert.equal(henna?.zone, 'East Freeport')
  assert.deepEqual(henna?.loc, { y: -246, x: -874 })
  // dropped: the mob, its zone and level
  assert.deepEqual(rowsOf('Glowing Sword Hilt', 'dropped'), [{ kind: 'dropped', from: 'Xicotl', zone: 'Mistmoore Castle', level: '39-41' }])
  // questReward: the quest page
  assert.ok(rowsOf('SoulFire', 'questReward').some((r) => r.from === "Zimel's Blades (SoulFire)"))
  // foraged and groundSpawn
  assert.ok(rowsOf('Misty Acorn', 'foraged').some((r) => r.zone === 'Misty Thicket'))
  assert.ok(rowsOf('Barbarian Femur', 'groundSpawn').some((r) => r.loc?.y === 1405))
})

test("the tags the tab shows for Zimel's Blades' three example items", () => {
  assert.deepEqual(questItemKinds(ITEMS['Bog Juice']), ['crafted'])
  // A quest somewhere rewards the champagne too; the vendor is how it is got.
  assert.deepEqual(questItemKinds(ITEMS["Drom's Champagne"]), ['purchased'])
  assert.deepEqual(questItemKinds(ITEMS['Glowing Sword Hilt']), ['dropped'])
  assert.deepEqual(questItemTags(ITEMS['Bunker Cell #1']), ['none'])
  assert.equal(ITEMS['Bunker Cell #1'].noPage, true)
  assert.deepEqual(ITEMS['Bunker Cell #1'].usedBy, ["Zimel's Blades (SoulFire)"])
})

test('rows are capped per kind, in the fixed order, and counts hold the real totals', () => {
  for (const [name, info] of Object.entries(ITEMS)) {
    const order = info.sources.map((s) => QUEST_ITEM_SOURCE_ORDER.indexOf(s.kind))
    assert.deepEqual(order, [...order].sort((a, b) => a - b), `${name}: sources in the fixed order`)
    for (const kind of QUEST_ITEM_SOURCE_ORDER) {
      const shown = info.sources.filter((s) => s.kind === kind).length
      assert.ok(shown <= MAX_ROWS, `${name}: at most ${String(MAX_ROWS)} ${kind} rows`)
      const total = info.counts?.[kind]
      if (total !== undefined) assert.ok(total > shown && (shown === MAX_ROWS || shown === REWARD_ROWS), `${name}: ${kind} total over its rows`)
    }
  }
  // Bone Chips drop from far more than five mobs.
  assert.ok((ITEMS['Bone Chips'].counts?.dropped ?? 0) > MAX_ROWS)
  assert.ok((ITEMS['Bone Chips'].usedBy ?? []).length > 5)
})

const mob = (page: string, more: Partial<MobEntry> = {}): MobEntry => ({ page, name: page, ...more })

test('an NPC is found by title, through a redirect, with a header note taken off, and as one of a list', () => {
  const npcs = buildQuestNpcs({
    quests: [
      { name: 'Q', page: 'Q', giver: 'A Hulking Gorilla', relatedNpcs: ['Groflah Steadirt (-211, -884)', 'Kargek Redblade, Wenden Blackhammer', 'Nobody Known'] }
    ],
    details: {},
    mobs: [
      mob('A hulking gorilla', { level: '24-28', zones: ['Cazic Thule'] }),
      mob('Groflah Steadirt', { zones: ['North Freeport'], loc: [{ ns: -16, ew: 529 }] }),
      mob('Kargek Redblade', { zones: ['East Freeport'], level: '50', class: 'Warrior', loc: [{ ns: 1, ew: 2 }] }),
      mob('Wenden Blackhammer', { zones: ['East Freeport'], level: '50', class: 'Warrior', loc: [{ ns: 3, ew: 4 }] })
    ],
    redirects: [{ from: 'A Hulking Gorilla', to: 'A hulking gorilla' }]
  })
  assert.deepEqual(npcs['A Hulking Gorilla'], { zones: ['Cazic Thule'], level: '24-28' })
  assert.deepEqual(npcs['Groflah Steadirt (-211, -884)'], { zones: ['North Freeport'], loc: { y: -16, x: 529 } })
  // A list keeps what its NPCs share, and each is also there under its own name.
  assert.deepEqual(npcs['Kargek Redblade, Wenden Blackhammer'], { zones: ['East Freeport'], level: '50', class: 'Warrior' })
  assert.deepEqual(npcs['Wenden Blackhammer'].loc, { y: 3, x: 4 })
  assert.deepEqual(npcs['Nobody Known'], { noPage: true })
  assert.deepEqual(listedNames('Ostorm, Genni and Vilissia'), ['Ostorm', 'Genni', 'Vilissia'])
})

test('pages that share an in-game name are told apart by the quest\'s zone, else only what they share is kept', () => {
  const bandits = [
    mob('A bandit (Lake Rathe)', { name: 'a bandit', zones: ['Lake Rathetear'], level: '18-22' }),
    mob('A bandit (Western Karana)', { name: 'a bandit', zones: ['Western Karana'], level: '8-12' })
  ]
  const one = buildQuestNpcs({ quests: [{ name: 'Q', page: 'Q', startZone: 'Western Karana', relatedNpcs: ['a bandit'] }], details: {}, mobs: bandits, redirects: [] })
  assert.deepEqual(one['a bandit'], { zones: ['Western Karana'], level: '8-12' })
  const both = buildQuestNpcs({ quests: [{ name: 'Q', page: 'Q', startZone: 'Qeynos Hills', relatedNpcs: ['a bandit'] }], details: {}, mobs: bandits, redirects: [] })
  assert.deepEqual(both['a bandit'], { zones: ['Lake Rathetear', 'Western Karana'] })
})

test('committed NPCs: a giver with its zone, position, class and factions; a redirect name resolved', () => {
  assert.deepEqual(NPCS['Tykar Renlin'], { zones: ['East Freeport'], level: '21', loc: { y: -236, x: -855, z: -52 }, class: 'Rogue', factions: ['True Spirit'] })
  // The Rain Caller checklist links [[A Hulking Gorilla]]; the mob page is "A hulking gorilla".
  assert.deepEqual(NPCS['A Hulking Gorilla']?.zones, ['Cazic Thule'])
  assert.equal(NPCS['A Hulking Gorilla']?.noPage, undefined)
})
