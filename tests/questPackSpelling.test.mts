// Names a quest page misspells (owner, 2026-12-05: "correct typo's ... the users put into the guide"):
// questResolve.ts's spelling step and closeness rule, the NPC and item packs' use of them, the pack's
// NPC and zone rename to the record's name (questPack.ts `withFixedNames`: no step id or node key moves,
// so a saved tick stays), and a reader's `spellings` claim through validation, compare and the store.
// Names from the wiki's quest pages (not game log); hand-written readings, no model.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NameIndex, spellingClose, spellingKey, spellingWords, wordOrderKey, zoneNameIndex } from '../scripts/sources/questResolve'
import { buildQuestItems, itemNameIndex, itemSpellingFix } from '../scripts/sources/questItemPack'
import { buildQuestNpcs, npcSpellingFixes } from '../scripts/sources/questNpcPack'
import { buildQuestNames } from '../scripts/sources/questNames'
import { buildQuestPack, ITEM_WHERE_FILE, nameFold, nameIndexes, nearNames, withFixedNames } from '../scripts/sources/questPack'
import { compareReading, rulesHash } from '../scripts/sources/questReviewCompare'
import { applyQuestReviews, overrideFrom } from '../scripts/sources/questReviewStore'
import type { QuestReview } from '../scripts/sources/questReviewStore'
import { recordsOf, resolverFor, validateReading } from '../scripts/sources/questReviewValidate'
import { checkReaderOutput } from '../scripts/sources/questReviewSchema'
import type { MobEntry } from '../src/shared/mobTypes'
import type { QuestDetail } from '../src/shared/quests/types'
import { EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { questItemShownName, questShownNames, questTextParts } from '../src/shared/quests/questItemCard'
import { questOldSteps } from '../src/shared/quests/questGraphView'
import { questTickKey } from '../src/shared/quests/questProgressStore'
import type { QuestPackIndexes } from '../src/shared/quests/questPackCodec'
import { readQuestPackInputs } from '../scripts/sources/questPackInputs'
import { readQuestReviews } from '../scripts/sources/questReviewStore'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
import { LENKA_QUEST, LENKA_RULES, LENKA_WIKI, NAMES, lenkaReading } from './questReviewFixtures.mts'

test('the spelling key: possessive, quotes, articles anywhere, every word singular, ordinals, spaces', () => {
  assert.deepEqual(spellingWords("Karnors's Castle"), ['karnor', 'castle'])
  assert.equal(spellingKey('Sleepers Key'), spellingKey("Sleeper's Key"))
  assert.equal(spellingKey('Falchion of the Koada`Vie'), spellingKey("Falchion of the Koada'Vie"))
  assert.equal(spellingKey('Scout Cape'), spellingKey('Scouts Cape'))
  assert.equal(spellingKey('Small Pieces of Ore'), spellingKey('Small Piece of Ore'))
  assert.equal(spellingKey('Piece of Medallion'), spellingKey('Piece of a medallion'))
  assert.equal(spellingKey('Ytyrs the Reborn'), spellingKey('Ytyrs Reborn'))
  assert.equal(spellingKey('Will O Wisp'), spellingKey('A Willowisp'))
  assert.equal(wordOrderKey('Neriak 3rd Gate'), wordOrderKey('Neriak - Third Gate'))
  assert.equal(wordOrderKey('Qeynos North'), wordOrderKey('North Qeynos'))
  assert.notEqual(spellingKey('Blood Ink'), spellingKey('Blood Wine'))
})

test('the spelling step comes last: an earlier step decides, two records are ambiguous', () => {
  const ix = new NameIndex<string>((v) => v)
  for (const n of ["Sleeper's Key", 'Bandages', 'Rune of Ash', 'Runes of Ash']) ix.add(n, n)
  assert.deepEqual(ix.resolve('Sleepers Key'), { value: "Sleeper's Key", step: 'spelling' })
  assert.deepEqual(ix.resolve('bandage'), { value: 'Bandages', step: 'number' })
  // two records the spelling key meets: nothing is guessed
  assert.deepEqual(ix.resolve("Rune's of Ash"), { ambiguous: ['Rune of Ash', 'Runes of Ash'], step: 'spelling' })
  assert.equal(ix.resolve('Sleeper Keys Ring'), undefined)
})

test("zones: a slip of the table's name, in any word order", () => {
  const zones = zoneNameIndex([{ name: "Karnor's Castle" }, { name: 'North Qeynos' }, { name: 'Neriak - Third Gate' }, { name: 'The Western Plains of Karana', aliases: ['West Karana'] }])
  assert.deepEqual(zones.resolve("Karnors's Castle"), { value: "Karnor's Castle", step: 'spelling' })
  assert.deepEqual(zones.resolve('Qeynos North'), { value: 'North Qeynos', step: 'spelling' })
  assert.deepEqual(zones.resolve('Neriak 3rd Gate'), { value: 'Neriak - Third Gate', step: 'spelling' })
  assert.deepEqual(zones.resolve('West Karanas'), { value: 'The Western Plains of Karana', step: 'spelling' })
})

test('the closeness rule a reader claim is held to', () => {
  for (const [page, record] of [
    ['Seamus Felligan', 'Shamus Felligan'],
    ['Tascar Tissleplay', 'Tacar tissleplay'],
    ['Fironia Vie', 'Firiona Vie'],
    ['Warsilik Woods', "Warslik's Woods"],
    ['strathebone spider', 'Strathbone spider'],
    ['Oliunea Miltin', 'Olunea Miltin'],
    ['Qeynos South', 'South Qeynos']
  ]) assert.equal(spellingClose(page, record), true, `${page} / ${record}`)
  for (const [page, record] of [
    ['Note to Camin', 'Note to Tain'],
    ['Mardon', 'Caradon'],
    ['Ryla', 'Rykas'],
    ['Exterminator Galub', 'Exterminator Glurg'],
    ["Delius Thyme's Diary Pg. 74", "Delius Thyme's Diary Pg. 76"],
    ['magically locked poem', 'Magically Locked Tome'],
    ['Mining Cap 628', 'Miners Cap 628']
  ]) assert.equal(spellingClose(page, record), false, `${page} / ${record}`)
})

test('near: the close records of a name no step finds, candidates only', () => {
  const ix = new NameIndex<string>((v) => v.toLowerCase())
  for (const n of ['Shamus Felligan', 'Caradon', 'Rykas', 'Shamus Fell']) ix.add(n, n)
  assert.deepEqual(ix.near('Seamus Felligan').map((r) => r.name), ['Shamus Felligan'])
  assert.deepEqual(ix.near('Mardon'), [])
  assert.deepEqual(ix.near('Ryla'), [])
  assert.equal(ix.resolve('Seamus Felligan'), undefined)
})

const mob = (page: string, more: Partial<MobEntry> = {}): MobEntry => ({ page, name: page, ...more })

test("an NPC's misspelling counts when the quest's zones settle one page; a reader's claim when nothing is found", () => {
  const mobs = [mob('Neuven F`Lok', { zones: ['Plane of Knowledge'] }), mob('A Willowisp', { name: 'a willowisp', zones: ['Lake Rathetear'] }), mob('Shamus Felligan', { zones: ['Greater Faydark'] })]
  const quests = [
    { name: 'A', page: 'A', startZone: 'Plane of Knowledge', relatedNpcs: ["Neuven F'Lok"] },
    { name: 'B', page: 'B', startZone: 'Qeynos Hills', relatedNpcs: ['Will O Wisp'] },
    { name: 'C', page: 'C', startZone: 'Greater Faydark', giver: 'Seamus Felligan' }
  ]
  const src = { quests, details: {}, mobs, redirects: [] }
  assert.deepEqual(npcSpellingFixes(src), new Map([["Neuven F'Lok", 'Neuven F`Lok']]))
  const npcs = buildQuestNpcs({ ...src, fixed: new Map([['seamus felligan', 'Shamus Felligan']]) })
  assert.deepEqual(npcs["Neuven F'Lok"], { zones: ['Plane of Knowledge'], page: 'Neuven F`Lok' })
  // a willowisp is not where quest B is: no guess
  assert.deepEqual(npcs['Will O Wisp'], { noPage: true })
  assert.deepEqual(npcs['Seamus Felligan'], { zones: ['Greater Faydark'], page: 'Shamus Felligan' })
})

test("an item's misspelling takes the record's sources and page; a reader's claim the same", () => {
  const items = {
    "sleeper's key": { page: "Sleeper's Key", name: "Sleeper's Key", foraged: ['Kael Drakkel'] },
    'shiny pebble': { page: 'Shiny Pebble', name: 'Shiny Pebble', foraged: ['Qeynos Hills'] }
  }
  const names = buildQuestNames({ itemTitles: [], items, mobs: [], redirects: [], questPages: [] })
  const ix = itemNameIndex(items, names)
  assert.equal(itemSpellingFix(items, names, ix, 'Sleepers Key'), "Sleeper's Key")
  assert.equal(itemSpellingFix(items, names, ix, "Sleeper's Key"), undefined)
  const out = buildQuestItems({
    quests: [{ name: 'Q', page: 'Q', requiredItems: ['Sleepers Key', 'Shinny Pebble'] }],
    details: {},
    items,
    mobs: [],
    where: { note: '', pages: 0, soldBy: {}, ground: {} },
    names,
    fixed: new Map([['shinny pebble', 'Shiny Pebble']])
  })
  assert.deepEqual(out['Sleepers Key'], { sources: [{ kind: 'foraged', zone: 'Kael Drakkel' }], usedBy: ['Q'], page: "Sleeper's Key", misspelt: true })
  assert.deepEqual(out['Shinny Pebble'], { sources: [{ kind: 'foraged', zone: 'Qeynos Hills' }], usedBy: ['Q'], page: 'Shiny Pebble', misspelt: true })
})

test('only a misspelling is shown by the record: a plural or an article keeps the page words', () => {
  const items = { bandages: { page: 'Bandages', name: 'Bandages' }, "sleeper's key": { page: "Sleeper's Key", name: "Sleeper's Key" } }
  const names = buildQuestNames({ itemTitles: [], items, mobs: [], redirects: [], questPages: [] })
  const out = buildQuestItems({ quests: [{ name: 'Q', page: 'Q', requiredItems: ['bandage', 'Sleepers Key'] }], details: {}, items, mobs: [], where: { note: '', pages: 0, soldBy: {}, ground: {} }, names })
  assert.equal(out.bandage.page, 'Bandages')
  assert.equal(out.bandage.misspelt, undefined)
  assert.equal(questItemShownName('bandage', out.bandage), 'bandage')
  assert.equal(questItemShownName('Sleepers Key', out['Sleepers Key']), "Sleeper's Key")
  // the shown words still find the item's key in a line, so its card opens
  const shown = questShownNames(['Sleepers Key'], out)
  assert.deepEqual(questTextParts("Give Sleeper's Key to Shamus", ['Sleepers Key'], shown), [{ text: 'Give ' }, { text: "Sleeper's Key", item: 'Sleepers Key' }, { text: ' to Shamus' }])
})

test("the pack writes our NPC and zone name in the page's place; an item keeps the page's spelling (its node key)", () => {
  const items = { "sleeper's key": { page: "Sleeper's Key", name: "Sleeper's Key" } }
  const mobs = [mob('Shamus Felligan')]
  const names = buildQuestNames({ itemTitles: [], items, mobs, redirects: [], questPages: [] })
  const inp = { items, mobs, names }
  const detail: QuestDetail = {
    steps: [{ id: 'a', order: 0, kind: 'give', text: 'Give Sleepers Key to Seamus Felligan', npc: 'Seamus Felligan', zone: 'Qeynos North', gives: [{ item: 'Sleepers Key', count: 2 }] }],
    handIns: [{ item: 'Sleepers Key' }],
    sayLines: [{ npc: 'Seamus Felligan', say: 'hail' }],
    spellings: [
      { kind: 'item', page: 'Sleepers Key', means: "sleeper's key" },
      { kind: 'npc', page: 'Seamus Felligan', means: 'shamus felligan' },
      { kind: 'zone', page: 'Qeynos North', means: 'North Qeynos' }
    ]
  }
  const out = withFixedNames({ Q: detail }, inp, nameFold(inp)).Q
  assert.equal(out.spellings, undefined)
  assert.deepEqual(out.steps?.[0], { id: 'a', order: 0, kind: 'give', text: 'Give Sleepers Key to Seamus Felligan', npc: 'Shamus Felligan', zone: 'North Qeynos', gives: [{ item: 'Sleepers Key', count: 2 }] })
  assert.deepEqual(out.handIns, [{ item: 'Sleepers Key' }])
  assert.deepEqual(out.sayLines, [{ npc: 'Shamus Felligan', say: 'hail' }])
  assert.equal(rulesHash(detail), rulesHash({ ...detail, spellings: undefined }))
})

/** Every node key of each page's own graph (sub-quests and recipes closed), by page. */
function nodeKeys(pack: { details: QuestPackIndexes['details']; items: QuestPackIndexes['items']; npcs: QuestPackIndexes['npcs'] }, quests: readonly QuestEntry[], pages: readonly string[]): Map<string, string[]> {
  const byPage = new Map(quests.map((q) => [q.page, q]))
  return new Map(
    pages.map((page) => {
      const g = buildQuestGraph({ quests: [must(byPage, page)], catalog: (p) => byPage.get(p), details: pack.details, items: pack.items, npcs: pack.npcs })
      return [page, g.nodes.map((n) => n.key).sort()]
    })
  )
}

/** The real pack as shipped, built once for the tests below. */
let real: { inputs: ReturnType<typeof readQuestPackInputs>; where: Parameters<typeof buildQuestPack>[1]; reviews: QuestReview[]; shown: ReturnType<typeof buildQuestPack> } | undefined
function realPack(): NonNullable<typeof real> {
  if (real !== undefined) return real
  const inputs = readQuestPackInputs(ROOT)
  const where = JSON.parse(readFileSync(join(ROOT, ITEM_WHERE_FILE), 'utf8')) as Parameters<typeof buildQuestPack>[1]
  const reviews = readQuestReviews(ROOT)
  real = { inputs, where, reviews, shown: buildQuestPack(inputs, where, reviews) }
  return real
}

test('real files: the rename moves no step id and no node key, and a tick saved before still lands on its step', () => {
  const { inputs, where, reviews, shown } = realPack()
  const asPage = buildQuestPack(inputs, where, reviews, { fixSpellings: false })
  const pages = Object.keys(shown.details).filter((p) => JSON.stringify(shown.details[p].steps) !== JSON.stringify(asPage.details[p].steps))
  // a property, not a count: the files change at every refresh; only that some page is renamed at all
  assert.ok(pages.length > 0)
  for (const page of pages) {
    assert.deepEqual(shown.details[page].steps?.map((s) => s.id), asPage.details[page].steps?.map((s) => s.id), page)
    assert.deepEqual(shown.details[page].steps?.map((s) => s.gives ?? s.receives ?? s.needs), asPage.details[page].steps?.map((s) => s.gives ?? s.receives ?? s.needs), page)
  }
  const before = nodeKeys(asPage, inputs.quests, pages)
  const after = nodeKeys(shown, inputs.quests, pages)
  const byPage = new Map(inputs.quests.map((q) => [q.page, q]))
  for (const page of pages) {
    assert.deepEqual(after.get(page), before.get(page), page)
    const ticks = Object.fromEntries((before.get(page) ?? []).map((key) => [questTickKey(page, key), true]))
    const g = buildQuestGraph({ quests: [must(byPage, page)], catalog: (p) => byPage.get(p), details: shown.details, items: shown.items, npcs: shown.npcs })
    assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, g, [page]), [], page)
  }
})

test("real files: a misspelt item is SHOWN by our record's name, and no step id, node key or saved tick moves", () => {
  // owner, 2026-12-05: a name the page misspells shows our record's name in the step text and the node title
  const { inputs, shown } = realPack()
  const spelt = Object.keys(shown.items).filter((name) => shown.items[name].misspelt === true)
  // a property, not a count: the files change at every refresh
  assert.ok(spelt.length > 0)
  const plain: typeof shown.items = Object.fromEntries(Object.entries(shown.items).map(([name, { misspelt: _m, ...info }]) => [name, info]))
  const byPage = new Map(inputs.quests.map((q) => [q.page, q]))
  const names = spelt.map((n) => JSON.stringify(n))
  const pages = inputs.quests.filter((q) => names.some((n) => JSON.stringify(shown.details[q.page] ?? {}).includes(n) || JSON.stringify(q).includes(n))).map((q) => q.page)
  assert.ok(pages.length > 0)
  let renamed = 0
  for (const page of pages) {
    const graph = (items: typeof shown.items): QuestGraph => buildQuestGraph({ quests: [must(byPage, page)], catalog: (p) => byPage.get(p), details: shown.details, items, npcs: shown.npcs })
    const before = graph(plain)
    const after = graph(shown.items)
    assert.deepEqual(after.nodes.map((n) => n.key).sort(), before.nodes.map((n) => n.key).sort(), page)
    const stepIds = (g: QuestGraph): string[] => g.nodes.map((n) => (n.step === undefined ? '' : `${n.step.page}|${n.step.id}`)).sort()
    assert.deepEqual(stepIds(after), stepIds(before), page)
    const ticks = Object.fromEntries(before.nodes.map((n) => [questTickKey(page, n.key), true]))
    assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, after, [page]), [], page)
    for (const n of after.nodes) {
      const was = must(before.byKey, n.key)
      if (n.lines[1] === was.lines[1] && n.verb === was.verb) continue
      renamed++
      // what changed is the item's words, to our record's: nothing else on the line
      const item = spelt.find((s) => was.lines[1].includes(s) || was.verb.includes(s))
      assert.ok(item !== undefined, `${page}: ${was.lines[1]} -> ${n.lines[1]}`)
      const record = questItemShownName(item, shown.items[item])
      assert.equal(n.lines[1], was.lines[1].split(item).join(record), page)
      assert.equal(n.verb, was.verb.split(item).join(record), page)
    }
  }
  assert.ok(renamed > 0)
})

// ---- a reader's claim ---------------------------------------------------------------------------

const ctx = { wikitext: LENKA_WIKI, resolves: resolverFor(NAMES, LENKA_QUEST, LENKA_RULES), records: recordsOf(NAMES) }

test('a claim stands when the spelling is on the page, the record ours and the two close', () => {
  const r = lenkaReading()
  r.spellings = [{ kind: 'npc', page: 'Oliunea Miltin', means: 'Olunea Miltin' }]
  assert.equal(checkReaderOutput(r).ok, true)
  const v = validateReading(r, ctx)
  assert.deepEqual(v.validation, { ok: true, unmatched: [], unresolved: [] })
  assert.deepEqual(v.fields.spellings, r.spellings)
})

test('a claim off the page or to no record of ours rejects; a loose one is dropped and listed', () => {
  const off = lenkaReading()
  off.spellings = [{ kind: 'npc', page: 'Olinea Miltin', means: 'Olunea Miltin' }]
  assert.deepEqual(validateReading(off, ctx).validation.unmatched, ['npc "Olinea Miltin": not on the page'])
  const none = lenkaReading()
  none.spellings = [{ kind: 'npc', page: 'Oliunea Miltin', means: 'Oliver Miltin' }]
  const n = validateReading(none, ctx).validation
  assert.equal(n.ok, false)
  assert.deepEqual(n.unmatched, ['spelling npc "Oliunea Miltin" -> "Oliver Miltin": "Oliver Miltin" is no npc of our data'])
  const loose = lenkaReading()
  loose.spellings = [
    { kind: 'npc', page: 'Oliunea Miltin', means: 'Bronto Thudfoot' },
    { kind: 'npc', page: 'Lenka Stoutheart', means: 'Toala Nehron' }
  ]
  const l = validateReading(loose, ctx)
  assert.equal(l.validation.ok, true)
  assert.equal(l.fields.spellings, undefined)
  assert.deepEqual(l.validation.unresolved, [
    'spelling npc "Oliunea Miltin" -> "Bronto Thudfoot": not close by the spelling rule, dropped',
    'spelling npc "Lenka Stoutheart" -> "Toala Nehron": "Lenka Stoutheart" is a name of our data already, dropped'
  ])
})

test('compare: a claim the rules lack is additive, another record contradicts, a rule-found one left out is no claim', () => {
  const rules: QuestDetail = { ...LENKA_RULES, spellings: [{ kind: 'item', page: 'Fish Scale', means: 'Fish Scales' }] }
  const claim = { kind: 'npc' as const, page: 'Oliunea Miltin', means: 'Olunea Miltin' }
  const add = compareReading({ spellings: [claim] }, rules)
  assert.deepEqual(add.differences.map((d) => [d.field, d.additive]), [['spellings', true]])
  assert.deepEqual(compareReading({ spellings: [{ kind: 'item', page: 'fish scale', means: 'Bone Chips' }] }, rules).differences.map((d) => d.additive), [false])
  assert.deepEqual(compareReading({ spellings: [{ kind: 'item', page: 'Fish Scale', means: 'fish scales' }] }, rules).differences, [])
  assert.deepEqual(compareReading({ spellings: [] }, rules).differences, [])
})

test("the store: a claim joins the rules' spellings (the claim wins) and retires when the rules find it", () => {
  const page = "Lenka's Pouch"
  const rules: QuestDetail = { ...LENKA_RULES, spellings: [{ kind: 'item', page: 'Fish Scale', means: 'Fish Scales' }] }
  const fields = { spellings: [{ kind: 'npc' as const, page: 'Oliunea Miltin', means: 'Olunea Miltin' }, { kind: 'item' as const, page: 'Fish Scale', means: 'Fish Scales' }] }
  const cmp = compareReading(fields, rules)
  const override = overrideFrom(fields, rules, cmp)
  assert.deepEqual(override, { spellings: fields.spellings })
  const review: QuestReview = { page, pageid: 15544, pageRev: 174357, rulesHash: rulesHash(rules), reviewedAt: '2026-12-05', by: 'ai', verdict: 'override', override }
  const revs = { '15544': 174357 }
  const applied = applyQuestReviews({ [page]: rules }, [review], revs)
  assert.deepEqual(applied.applied, [page])
  assert.deepEqual(applied.details[page].spellings, [rules.spellings?.[0], fields.spellings[0]])
  assert.deepEqual(applied.details[page].steps, rules.steps)
  // the wiki fixed, or a rule now finds it: nothing left to differ, the override retires
  const caught: QuestDetail = { ...rules, spellings: fields.spellings }
  assert.deepEqual(applyQuestReviews({ [page]: caught }, [{ ...review, rulesHash: rulesHash(caught) }], revs).retired, [page])
})

test('in-our-data checks fold as the pack does: a faction by its squash, a zone through the resolve tables', () => {
  const names = buildQuestNames({
    itemTitles: [],
    items: {},
    mobs: [{ page: 'A Priest', name: 'a priest', factions: ['Temple of Solusek Ro', 'Shadowed Men'] }],
    redirects: [],
    questPages: []
  })
  const r = resolverFor(names, { name: 'Q', page: 'Q' }, {})
  assert.equal(r.faction('TempleofSolusekRo'), true)
  assert.equal(r.faction('ShadowedMen'), true)
  assert.equal(r.faction('Shadowed Men (Faction)'), true)
  assert.equal(r.faction('Coalition of Underground Tradefolk'), false)
  // `isFaction` itself stays exact: the parsers tell a link's kind by it
  assert.equal(names.isFaction('ShadowedMen'), false)
  const ix = { item: new NameIndex<string>((v) => v), npc: new NameIndex<string>((v) => v), zone: zoneNameIndex([{ name: 'North Qeynos' }]) }
  assert.equal(recordsOf(names).zone('Qeynos North'), false)
  assert.equal(recordsOf(names, ix).zone('Qeynos North'), true)
})

test("near names: a name no step finds gets its close records; a known name or a group gets none", () => {
  const items = { "sleeper's key": { page: "Sleeper's Key", name: "Sleeper's Key" } }
  const mobs = [mob('Shamus Felligan'), mob('A gnoll (Blackburrow)', { name: 'a gnoll' }), mob('A gnoll (Qeynos Hills)', { name: 'a gnoll' })]
  const names = buildQuestNames({ itemTitles: [], items, mobs, redirects: [], questPages: ['Goblin Caster Necklace'] })
  const ix = nameIndexes({ items, mobs, names })
  const near = nearNames(ix, { names }, [
    { kind: 'npc', name: 'Seamus Felligan' },
    { kind: 'npc', name: 'Shamus Felligan' },
    { kind: 'npc', name: 'gnolls' },
    { kind: 'item', name: 'Sleepers Key' },
    { name: 'Seamus Felligan' },
    { name: 'Goblin Caster Necklace' }
  ])
  assert.deepEqual(near, [{ kind: 'npc', page: 'Seamus Felligan', records: ['Shamus Felligan'] }])
})
