// A name as a quest page spells it, found in our data (scripts/sources/questResolve.ts) and used by the
// quest pack's item, NPC, zone and faction readings (questItemPack.ts, questNpcPack.ts, questPack.ts).
// Names from the wiki's quest pages, not game log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factionNameIndex, NameIndex, numberKey, singularWord, zoneNameIndex } from '../scripts/sources/questResolve'
import { buildQuestItems, itemNameIndex } from '../scripts/sources/questItemPack'
import { buildQuestNpcs } from '../scripts/sources/questNpcPack'
import { isGenericItem, isGenericNpc } from '../scripts/quest-unresolved.mts'
import type { MobEntry } from '../src/shared/mobTypes'

const redirects = new Map([
  ['mistmoore', 'Mistmoore Castle'],
  ['hall of the ebon mask', 'Ebon Mask']
])
const redirect = (name: string): string => redirects.get(name.toLowerCase()) ?? name

test('the steps run in order and the first that finds anything decides', () => {
  const ix = new NameIndex<string>((v) => v, { redirect, spacing: true })
  for (const [name, value] of [
    ['Bandages', 'Bandages'],
    ['Hall of the Ebon Mask', 'Hall of the Ebon Mask'],
    ['Ebon Mask', 'Ebon Mask'],
    ['Froglok Head', 'Froglok Head'],
    ['Temple of Solusek Ro', 'Temple of Solusek Ro'],
    ['Castle Mistmoore', 'Castle Mistmoore'],
    ['Mistmoore Castle', 'Castle Mistmoore']
  ]) ix.add(name, value)
  assert.deepEqual(ix.resolve('Bandages'), { value: 'Bandages', step: 'exact' })
  assert.deepEqual(ix.resolve('bandages'), { value: 'Bandages', step: 'case' })
  // MediaWiki's own folding comes before a redirect: the underscore form is the faction, not the page it redirects to.
  assert.deepEqual(ix.resolve('Hall_of_the_Ebon_Mask'), { value: 'Hall of the Ebon Mask', step: 'case' })
  assert.deepEqual(ix.resolve('Mistmoore'), { value: 'Castle Mistmoore', step: 'redirect' })
  assert.deepEqual(ix.resolve('A Froglok Head'), { value: 'Froglok Head', step: 'article' })
  assert.deepEqual(ix.resolve('bandage'), { value: 'Bandages', step: 'number' })
  assert.deepEqual(ix.resolve('TempleofSolusekRo'), { value: 'Temple of Solusek Ro', step: 'spacing' })
  assert.equal(ix.resolve('Nothing Like It'), undefined)
  assert.equal(ix.resolve('  '), undefined)
})

test('a step that finds two records is ambiguous and stops: nothing is guessed', () => {
  const ix = new NameIndex<string>((v) => v)
  ix.add('Muffin', 'Muffin')
  ix.add('Muffins', 'Muffins')
  ix.add('Bear Pelt', 'Bear Pelt')
  // two records whose plural and singular meet
  assert.deepEqual(ix.resolve('muffinn'), undefined)
  const r = ix.resolve('the muffins')
  assert.equal(r?.step, 'article')
  assert.equal(r?.value, 'Muffins')
  assert.deepEqual(ix.resolve('Muffin Tops'), undefined)
  const amb = new NameIndex<string>((v) => v)
  amb.add('Berry', 'a')
  amb.add('Berries', 'b')
  assert.deepEqual(amb.resolve('berrys'), { ambiguous: ['a', 'b'], step: 'number' })
  // one record under two spellings is one record
  const one = new NameIndex<string>((v) => v.toLowerCase())
  one.add('Circle of Unseen Hands', 'Circle of Unseen Hands')
  one.add('Circle Of Unseen Hands', 'circle of unseen hands')
  assert.equal(one.resolve('circle of unseen hands')?.value, 'Circle of Unseen Hands')
})

test('singular and plural by the plain endings; a word it cannot read stays', () => {
  assert.equal(singularWord('bandages'), 'bandage')
  assert.equal(singularWord('berries'), 'berry')
  assert.equal(singularWord('boxes'), 'box')
  assert.equal(singularWord('glass'), 'glass')
  assert.equal(singularWord('cactus'), 'cactus')
  assert.equal(singularWord('ore'), 'ore')
  assert.equal(numberKey('A Kerra Isle Beetle eyes'), 'kerra isle beetle eye')
})

test("zones: the table's own name, through the redirect cache and spacing; no plural step", () => {
  const zones = zoneNameIndex(
    [
      { name: 'Castle Mistmoore', aliases: ['Mistmoore Castle'] },
      { name: 'Everfrost Peaks' },
      { name: 'Butcherblock Mountains' }
    ],
    (n) => ({ everfrost: 'Everfrost Peaks', butcherblock: 'Butcherblock Mountains' })[n.toLowerCase()] ?? n
  )
  assert.equal(zones.resolve('Mistmoore Castle')?.value, 'Castle Mistmoore')
  assert.equal(zones.resolve('Everfrost')?.value, 'Everfrost Peaks')
  assert.equal(zones.resolve('ButcherBlock')?.value, 'Butcherblock Mountains')
  assert.equal(zones.resolve('ButcherblockMountains')?.value, 'Butcherblock Mountains')
  assert.equal(zones.resolve('Everfrost Peak'), undefined)
})

test("factions: one faction is every spelling of one spacing key, named as the mob pages spell it most, with spaces", () => {
  const mobs = [
    { factions: ['Circle of Unseen Hands', 'Temple of Solusek Ro', 'The Dead'] },
    { factions: ['Circle of Unseen Hands', 'CircleofUnseenHands', 'Qeynos Citizen'] },
    { factions: ['Circle Of Unseen Hands', 'CarsonMcCabe'] },
    { factions: ['Carson McCabe'] }
  ]
  const f = factionNameIndex(mobs)
  assert.equal(f.resolve('CircleofUnseenHands')?.value, 'Circle of Unseen Hands')
  assert.equal(f.resolve('TempleofSolusekRo')?.value, 'Temple of Solusek Ro')
  assert.equal(f.resolve('CarsonMcCabe')?.value, 'Carson McCabe')
  assert.equal(f.resolve('High_Council_of_Erudin'), undefined)
  // the article run into the name meets the spelled one
  assert.equal(f.resolve('TheDead')?.value, 'The Dead')
  // a faction name is no count: no plural step
  assert.equal(f.resolve('Qeynos Citizens'), undefined)
})

const mob = (page: string, more: Partial<MobEntry> = {}): MobEntry => ({ page, name: page, ...more })

test('an item the page spells loosely takes the record\'s sources, and links to its page', () => {
  const items = {
    bandages: { page: 'Bandages', name: 'Bandages', foraged: ['Qeynos Hills'] },
    'froglok head': { page: 'Froglok Head', name: 'Froglok Head', dropsFrom: [] },
    'muffin pan': { page: 'Muffin Pan', name: 'Muffin Pan' },
    'muffin pans': { page: 'Muffin Pans', name: 'Muffin Pans' }
  }
  const names = { isItem: (n: string) => n.toLowerCase() in items, redirect: (n: string) => n } as unknown as Parameters<typeof buildQuestItems>[0]['names']
  const out = buildQuestItems({
    quests: [{ name: 'Q', page: 'Q', requiredItems: ['bandage', 'A Froglok Head', 'muffin pan', 'the Muffin Pan', 'Nothing Like It'] }],
    details: {},
    items,
    mobs: [],
    where: { note: '', pages: 0, soldBy: {}, ground: {} },
    names
  })
  assert.deepEqual(out.bandage.sources, [{ kind: 'foraged', zone: 'Qeynos Hills' }])
  assert.equal(out.bandage.page, 'Bandages')
  assert.equal(out['A Froglok Head'].page, 'Froglok Head')
  assert.equal(out['A Froglok Head'].noPage, undefined)
  // found as written: no page to name
  assert.equal(out['muffin pan'].page, undefined)
  assert.equal(out['the Muffin Pan'].page, 'Muffin Pan')
  assert.deepEqual(out['Nothing Like It'].sources, [])
  assert.equal(out['Nothing Like It'].noPage, true)
  assert.equal(itemNameIndex(items, names).resolve('muffin pans')?.value, 'muffin pans')
})

test("an NPC by a looser spelling counts only when the quest's zones settle one page, and names that page", () => {
  const mobs = [
    mob('A Polar Bear', { name: 'a polar bear', zones: ['Everfrost Peaks'], level: '8' }),
    mob('Mammoth', { name: 'Mammoth', zones: ['Surefall Glade'] }),
    mob('A gnoll (Blackburrow)', { name: 'a gnoll', zones: ['Blackburrow'] }),
    mob('A gnoll (Qeynos Hills)', { name: 'a gnoll', zones: ['Qeynos Hills'] }),
    mob('Orc Prophet', { name: 'Orc Prophet', zones: ['Crushbone'] })
  ]
  const npcs = buildQuestNpcs({
    quests: [
      { name: 'A', page: 'A', startZone: 'Everfrost Peaks', relatedNpcs: ['polar bears', 'Mammoths'] },
      { name: 'B', page: 'B', startZone: 'Blackburrow', relatedNpcs: ['gnolls'] },
      { name: 'C', page: 'C', startZone: 'Qeynos Hills', relatedNpcs: ['kobolds'] },
      { name: 'D', page: 'D', startZone: 'Crushbone', relatedNpcs: ['the Orc Prophet'] }
    ],
    details: {},
    mobs,
    redirects: []
  })
  assert.deepEqual(npcs['polar bears'], { zones: ['Everfrost Peaks'], level: '8', page: 'A Polar Bear' })
  // one page, but not where the quest is: no guess
  assert.deepEqual(npcs.Mammoths, { noPage: true })
  assert.equal(npcs.gnolls.page, 'A gnoll (Blackburrow)')
  assert.deepEqual(npcs.kobolds, { noPage: true })
  assert.equal(npcs['the Orc Prophet'].page, 'Orc Prophet')
})

test('the unresolved list: a generic word, a group or a placeholder, never a proper name', () => {
  for (const name of ['letter', 'his head', 'Head', 'Journal', 'the Dice']) assert.ok(isGenericItem(name), name)
  for (const name of ['Bag of Zombie Flesh', "Anehan's Report"]) assert.ok(!isGenericItem(name), name)
  const words = new Set(['giant', 'druid', 'orc'])
  for (const name of ['Giants', 'Unkempt Druids', 'Various Troopers', 'ToV East Mobs', 'barkeep', 'FA']) assert.ok(isGenericNpc(name, words), name)
  for (const name of ['Arlena', 'Stanos', 'Ryla', 'Jeb Lumsed']) assert.ok(!isGenericNpc(name, words), name)
})
