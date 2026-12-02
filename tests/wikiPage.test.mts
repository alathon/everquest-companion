// The wiki page a Gaps row copies (owner ask, 2026-10-18), built in the layout of the wiki's own
// `Fire Beetle Eye` page: the era banner, only the fields the log fills, `dropsfrom` by zone.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dropsSeen, groupLine, itemPage, itemWhereTable, lootLine, mobFacts, mobPage, spellPage, stillNeeded, wikiCoin, wikiPageText } from '../src/shared/wikiPage'
import { sellersOf, vendorFinder } from '../src/shared/gapMobPage'
import { wikiZoneNamer } from '../src/shared/gapWikiZone'
import { killIndex, type KillMap } from '../src/shared/kills'
import type { GapRow } from '../src/shared/gaps'
import type { LootEvent } from '../src/shared/types'

test('an item page holds the banner, only the filled fields, the zone blocks and their categories', () => {
  const text = itemPage({
    name: 'Fire Beetle Eye',
    drops: [
      { zone: 'Misty Thicket', mob: 'a Klaknak drone', drops: 1 },
      { zone: 'East Commonlands', mob: 'a fire beetle', drops: 209 }
    ],
    merchantValue: 27,
    soldBy: [],
    crafted: false
  })
  assert.equal(
    text,
    [
      '{{Classic Era}}',
      '<onlyinclude>{{Itempage',
      '|itemname = Fire Beetle Eye',
      '|lucy_img_ID = ',
      '|merchant_value = 2s 7c',
      '|statsblock = ',
      'Size:   WT: <br>',
      'Class: <br>',
      'Race: <br>',
      '|dropsfrom = ',
      '',
      '[[East Commonlands]]',
      '',
      '* [[a fire beetle]]',
      '',
      '[[Misty Thicket]]',
      '',
      '* [[a Klaknak drone]]',
      '',
      '}}</onlyinclude>',
      '',
      '[[Category:East Commonlands]]',
      '[[Category:Misty Thicket]]',
      ''
    ].join('\n')
  )
})

test('a bought or crafted item says so; nothing seen leaves only the name and the open stats', () => {
  const text = itemPage({ name: 'Bread', drops: [], soldBy: [{ vendor: 'Baker Ian', zone: 'Qeynos Hills' }], crafted: true })
  assert.match(text, /\|soldby = \n\n\{\{ItemWhereTable\|\n/)
  // The blueprint's kinds, alphabetical (Help:Contents, Item Page Blueprint).
  assert.match(text, /\[\[Category:Player Crafted\]\]\n\[\[Category:Vendor Sold\]\]/)
  const bare = itemPage({ name: 'X', drops: [], soldBy: [], crafted: false })
  assert.equal(bare, '{{Classic Era}}\n<onlyinclude>{{Itempage\n|itemname = X\n|lucy_img_ID = \n|statsblock = \nSize:   WT: <br>\nClass: <br>\nRace: <br>\n}}</onlyinclude>\n')
})

// Review D1: the wiki's own `|soldby` on 1,243 of 1,278 pages. The rows below are copied byte for
// byte from cached pages (Fishing Grubs, Kael Drakkel's Bjorak Stonefist, Qeynos Aqueducts).
test('soldby is the wiki ItemWhereTable: padded cells, an empty directions cell, the loc in /loc order, closed on its own line', () => {
  const text = itemPage({
    name: 'Fishing Grubs',
    drops: [],
    soldBy: [
      { vendor: 'Kubder Restona', zone: 'Qeynos Aqueducts|Qeynos Catacombs', loc: [277, -384] },
      { vendor: 'Dansie McVicker', zone: 'Everfrost Peaks', loc: [3638, 697] },
      { vendor: 'Daria Smith', zone: 'Freeport|East Freeport', loc: [46, -226] }
    ],
    crafted: false
  })
  assert.ok(
    text.includes(
      [
        '|soldby = ',
        '',
        '{{ItemWhereTable|',
        '{{ItemWhereRow   | [[Everfrost Peaks]]               | [[Dansie McVicker]]           |               | (3638, 697) }}',
        '{{ItemWhereRow   | [[Freeport|East Freeport]]        | [[Daria Smith]]               |               | (46, -226) }}',
        '{{ItemWhereRow   | [[Qeynos Aqueducts|Qeynos Catacombs]] | [[Kubder Restona]]            |               | (277, -384) }}',
        '}}',
        '',
        '}}</onlyinclude>'
      ].join('\n')
    ),
    text
  )
  // A vendor whose spot is unknown leaves the cell empty, as the wiki's own rows do.
  assert.ok(itemWhereTable([{ vendor: 'Baker Ian', zone: 'Qeynos Hills' }]).includes('| [[Baker Ian]]                 |               |  }}\n}}\n'))
})

test('a soldby row places its vendor by the catalog: the page picked by zone, one spawn point or none', () => {
  const catalog = [
    { page: 'Dansie McVicker', name: 'Dansie McVicker', zones: ['Everfrost Peaks'], loc: [{ ns: 3638, ew: 697 }] },
    { page: 'Merchant Tyslin (South Felwithe)', name: 'Merchant Tyslin', zones: ['South Felwithe'], loc: [{ ns: 450, ew: -775 }] },
    { page: 'Merchant Tyslin (Rivervale)', name: 'Merchant Tyslin', zones: ['Rivervale'], loc: [{ ns: 1, ew: 2 }] },
    { page: 'Two Spot', name: 'Two Spot', zones: ['Halas'], loc: [{ ns: 1, ew: 2 }, { ns: 3, ew: 4 }] }
  ]
  const vendorAt = vendorFinder(catalog)
  assert.deepEqual(vendorAt('dansie mcvicker', []), { page: 'Dansie McVicker', zone: 'Everfrost Peaks', loc: [3638, 697] })
  assert.deepEqual(vendorAt('Merchant Tyslin', ['South Felwithe']), { page: 'Merchant Tyslin (South Felwithe)', zone: 'South Felwithe', loc: [450, -775] })
  assert.equal(vendorAt('Merchant Tyslin', ['Halas']), undefined, 'two pages and no zone to choose: none')
  assert.deepEqual(vendorAt('Two Spot', []), { page: 'Two Spot', zone: 'Halas' }, 'several spawn points: not placed')
  const row = (sources: string[], zones: string[]): GapRow => ({
    domain: 'item',
    name: 'Tyslin Tea',
    kinds: ['bought'],
    count: 1,
    first: '',
    last: '',
    details: { samples: [], sources: { entries: sources.map((name) => ({ name, n: 1 })), distinct: sources.length }, zones: { entries: zones.map((name) => ({ name, n: 1 })), distinct: zones.length } }
  })
  const page = wikiPageText(row(['Merchant Tyslin'], ['South Felwithe']), [], {}, { vendorAt })
  assert.match(page, /\{\{ItemWhereRow {3}\| \[\[South Felwithe\]\] +\| \[\[Merchant Tyslin \(South Felwithe\)\]\] \| {15}\| \(450, -775\) \}\}/)
  // A vendor the catalog lacks: its name as printed, the item's one zone, no loc.
  assert.match(wikiPageText(row(['Gnomish Peddler'], ['Ak`Anon']), [], {}, { vendorAt }), /\| \[\[Ak`Anon\]\] +\| \[\[Gnomish Peddler\]\] +\| {15}\| {2}\}\}/)
  // A vendor the catalog lacks, hailed beside a /loc: the log's own point, as its Mobs row's page
  // carries it (owner, 2026-11-10: Zok Crikk). A catalog page with several spots takes it too.
  const mobLocs = [{ mob: 'Zok Crikk', zone: 'rathemtn', points: [[-1239, 38, 4]] }, { mob: 'Two Spot', zone: 'halas', points: [[7, 8, 9], [1, 2, 3]] }]
  assert.match(wikiPageText(row(['Zok Crikk'], ['Rathe Mountains']), [], {}, { vendorAt, mobLocs }), /\| \[\[Rathe Mountains\]\] +\| \[\[Zok Crikk\]\] +\| {15}\| \(-1239, 38\) \}\}/)
  assert.match(wikiPageText(row(['Two Spot'], ['Halas']), [], {}, { vendorAt, mobLocs }), /\| \[\[Halas\]\] +\| \[\[Two Spot\]\] +\| {15}\| \(7, 8\) \}\}/)
  // The catalog's merchants that stock the item join the log's vendor, placed by their pages; one the
  // log named is not doubled (owner, 2026-11-10: Darkwood Bowstave, Asher beside Zok Rurpp).
  const stocked = [...catalog, { page: 'Asher', name: 'Asher', zones: ['Nektropos Undercrofts'], loc: [{ ns: -149, ew: 111 }], sells: ['Darkwood Bowstave'] }, { page: 'Zok Rurpp', name: 'Zok Rurpp', zones: ['Rathe Mountains'], sells: ['Darkwood Bowstave'] }]
  const both = wikiPageText({ ...row(['Zok Rurpp'], ['Rathe Mountains']), name: 'Darkwood Bowstave' }, [], {}, { vendorAt: vendorFinder(stocked), sellersOf: sellersOf(stocked), mobLocs: [...mobLocs, { mob: 'Zok Rurpp', zone: 'rathemtn', points: [[-1239, 38, 4]] }] })
  assert.match(both, /\| \[\[Nektropos Undercrofts\]\] +\| \[\[Asher\]\] +\| {15}\| \(-149, 111\) \}\}/)
  assert.match(both, /\| \[\[Rathe Mountains\]\] +\| \[\[Zok Rurpp\]\] +\| {15}\| \(-1239, 38\) \}\}/)
  assert.equal(both.match(/Zok Rurpp/g)?.length, 1)
  // The catalog's own spot still wins over the log's.
  assert.match(wikiPageText(row(['Dansie McVicker'], []), [], {}, { vendorAt, mobLocs: [{ mob: 'Dansie McVicker', zone: 'everfrost', points: [[1, 1, 1]] }] }), /\(3638, 697\) \}\}/)
})

test('prices are written the wiki way', () => {
  assert.deepEqual([wikiCoin(27), wikiCoin(40), wikiCoin(1143), wikiCoin(0)], ['2s 7c', '4s', '1p 1g 4s 3c', '0c'])
})

test('drops are counted in corpses per zone and mob from the loot ledger; a mob page rates each item by its kills in the wiki shape', () => {
  const loot: LootEvent[] = [
    { ts: 1, item: 'Black Lizard Talon', source: 'a lizardman forager', zone: 'The Feerrott' },
    { ts: 2, item: 'black lizard talon', source: 'a lizardman forager', zone: 'The Feerrott', count: 2 },
    { ts: 3, item: 'Black Lizard Talon', source: 'a hatchling', zone: 'The Feerrott' },
    { ts: 4, item: 'Other', source: 'a hatchling', zone: 'The Feerrott' }
  ]
  const kills = killIndex({ 'a lizardman forager': { display: 'a lizardman forager', count: 10 } } as unknown as KillMap)
  assert.deepEqual(dropsSeen('Black Lizard Talon', loot), [
    // A stack of 2 off one corpse is one drop: the rate is drops per kill.
    { zone: 'The Feerrott', mob: 'a lizardman forager', drops: 2 },
    { zone: 'The Feerrott', mob: 'a hatchling', drops: 1 }
  ])
  // On the mob's page, as the wiki keeps drop chances (owner, 2026-10-18).
  const forager: GapRow = { domain: 'mob', name: 'a lizardman forager', kinds: [], count: 1, first: '', last: '', details: { samples: [] } }
  assert.deepEqual(mobFacts(forager, loot, kills).loot, [{ item: 'Black Lizard Talon', drops: 2 }])
  assert.equal(mobFacts(forager, loot, kills).kills, 10)
  assert.match(wikiPageText(forager, loot, kills), /<li> \{\{:Black Lizard Talon\}\} <span class='drare'>\(Rare\)<\/span> <\/li>/)
})

test("a mob page's level range covers every /con, past the eight readings a row serves", () => {
  // Four levels under two standings fill the served entries; the ends of the range, conned once
  // each, are only in `all` (engine gaps_details.rs).
  const standings = ['apprehensive', 'indifferent']
  const entries = [29, 30, 31, 32].flatMap((l) => standings.map((s) => ({ name: `L${String(l)} ${s}`, n: 2 })))
  const all = ['L28 apprehensive', ...entries.map((e) => e.name), 'L33 indifferent']
  const conned = (cons: GapRow['details']['cons']): GapRow => ({ domain: 'mob', name: 'a nameless thing', kinds: ['considered'], count: 18, first: '', last: '', details: { samples: [], cons } })
  assert.deepEqual(mobFacts(conned({ entries, distinct: 10, all }), [], {}).levels, [28, 29, 30, 31, 32, 33])
  assert.match(wikiPageText(conned({ entries, distinct: 10, all }), [], {}), /\| level +?= 28-33\n/)
  // A row saved before `all` was served states what its entries hold.
  assert.deepEqual(mobFacts(conned({ entries, distinct: 8 }), [], {}).levels, [29, 30, 31, 32])
})

test('a mob page names its levels, zones and loot; an NPC-only spell says so', () => {
  const mob = mobPage({
    name: 'a scout from zanivar',
    zones: ['The Feerrott'],
    levels: [11, 13],
    loot: [{ item: 'Scalp', drops: 1 }],
    kills: 0,
    credited: 0,
    specials: ['Rampages'],
    points: [[-791, 173, -12]],
    factions: [
      { faction: 'Guards of Qeynos', adjust: -30 },
      { faction: 'Ring of Scale', adjust: 10 }
    ]
  })
  // The NPC Page Blueprint's whole layout, the log's values filled, the rest blank.
  for (const line of [
    '| imagefilename     = npc_a_scout_from_zanivar.png',
    '| name              = a scout from zanivar',
    '| race              = ',
    '| level             = 11-13',
    '| zone              = [[The Feerrott]]',
    '| location          = (-791, 173)',
    '| AC                = ',
    '| special           = Rampages',
    '| attacks_per_round = ',
    "| factions = \n\n* [[Guards of Qeynos]] <span class='profac'>(-30)</span>",
    "| opposing_factions = \n\n* [[Ring of Scale]] <span class='oppfac'>(10)</span>",
    '| related_quests = '
  ]) {
    assert.ok(mob.includes(line), line)
  }
  assert.match(mob, /<li> \{\{:Scalp\}\} <\/li>/)
  assert.match(mob, /\[\[Category:The Feerrott\]\]\n$/)
  // The wiki's Spell Page Blueprint layout, every field, empty where nothing states it: the template
  // prints a missing one as its raw name, `{{{slots}}}` (owner, 2026-10-24).
  const empty = (name: string, classes: string): string =>
    `{{Classic Era}}\n\n{{Spellpage|\n\n| spellname = ${name}\n\n| spellicon =\n\n| description =\n\n${classes}\n\n| items_with_effect =\n\n| slots =\n\n| skill =\n\n| mana =\n\n| range =\n\n| casting_time =\n\n| fizzle_time =\n\n| recast_time =\n\n| duration =\n\n| target_type =\n\n| spell_type =\n\n| resist =\n\n| msg_cast_on_you =\n\n| msg_cast_on_other =\n\n| msg_wears_off =\n\n| where_to_obtain =\n\n}}\n`
  assert.equal(spellPage({ name: 'Flame Jet', npcOnly: true }), `${empty('Flame Jet', '| classes =\n\nThis spell is cast by NPCs only.')}\n[[Category:NPC Only Spells]]\n`)
  assert.equal(spellPage({ name: 'Spark', npcOnly: false }), empty('Spark', '| classes ='))
})

test('a Gaps row picks its page by domain and takes the vendor value from a sale on loot', () => {
  const row: GapRow = {
    domain: 'item',
    name: 'Black Lizard Talon',
    kinds: ['looted'],
    count: 3,
    first: '',
    last: '',
    details: { samples: [], sales: { entries: [{ name: '3 silver', n: 2 }], distinct: 1 } }
  }
  assert.match(wikiPageText(row, [], {}), /\|merchant_value = 4s\n/)
})

// Owner, 2026-11-10: his A kobold (Rathe Mountains) page listed every rusty weapon and cloth piece one by one;
// the Drops tab files those as their group (2026-10-21), so the page does too. And a zone-titled row takes
// no loot from another zone's kobold.
test('a mob page lists a drop group as its group line, rated by any member, and a zone-titled row keeps to its zone', () => {
  const groups = { 'Rusty Weapons': ['Rusty Long Sword', 'Rusty Mace'], 'Cloth Armor': ['Cloth Cape', 'Cloth Gloves'] }
  const zones = { entries: [{ name: 'The Rathe Mountains', n: 4 }], distinct: 1 }
  // A zone-titled row's rates are over its own death tally (titledKills), the kill index's 20 for the plain row.
  const killers = { entries: [{ name: 'you', n: 20 }], distinct: 1 }
  const kobold = { domain: 'mob', name: 'a kobold', kinds: ['killed'], count: 4, first: '', last: '', details: { samples: [], zones, killers }, zoneTitled: true } as unknown as GapRow
  const loot: LootEvent[] = [
    { ts: 1, item: 'Rusty Long Sword', source: 'a kobold', zone: 'The Rathe Mountains' },
    { ts: 2, item: 'Rusty Mace', source: 'a kobold', zone: 'The Rathe Mountains 2 (Adaptive)' },
    { ts: 3, item: 'Cloth Cape', source: 'a kobold', zone: 'The Rathe Mountains' },
    { ts: 4, item: 'Kobold Scalp', source: 'a kobold', zone: 'The Rathe Mountains' },
    { ts: 5, item: 'Dusty Burlap Cape', source: 'a kobold', zone: 'The Warrens' }
  ]
  const kills = { 'a kobold': { count: 20, mob: 'a kobold' } } as unknown as Parameters<typeof wikiPageText>[2]
  const text = wikiPageText(kobold, loot, kills, { dropGroups: groups })
  assert.ok(text.includes("<li> [[Rusty Weapons]] <span class='drare'>(Rare)</span> </li>"), text)
  assert.ok(text.includes("<li> [[Cloth Armor]] <span class='drare'>(Rare)</span> </li>"), text)
  assert.ok(text.includes('<li> {{:Kobold Scalp}} '), text)
  assert.ok(!text.includes('Rusty Long Sword') && !text.includes('Dusty Burlap'), text)
  // The same loot on a plain row (no zone title) takes every zone, as before.
  const plain = wikiPageText({ ...kobold, zoneTitled: undefined } as unknown as GapRow, loot, kills, { dropGroups: groups })
  assert.ok(plain.includes('{{:Dusty Burlap Cape}}'), plain)
})

// Owner, 2026-11-28 (his revision 200710 of A kobold (Rathe Mountains), made from the app's Copy on
// 2026-11-10): the page carried the archived Warrens kobolds' loot, their four factions, their 0-2 gold
// and their 19 kills in the rates. The loot was guarded the next hour; the rest is guarded here, and the
// row's own drop tally no longer hands back what the zone test left out.
test("a zone-titled mob page takes no other zone's loot, factions, coin or kills", () => {
  const zones = { entries: [{ name: 'The Rathe Mountains', n: 120 }, { name: 'The Rathe Mountains 2 (Adaptive)', n: 3 }], distinct: 2 }
  const killers = { entries: [{ name: 'you', n: 118 }], distinct: 1 }
  // The engine files no Warrens mention on the row (its page covers that zone), so its drop tally is Rathe's alone.
  const drops = { entries: [{ name: 'Kobold Scalp', n: 6 }, { name: 'Kobold Talon', n: 2 }], distinct: 2 }
  const kobold = { domain: 'mob', name: 'a kobold', kinds: ['killed'], count: 200, first: '', last: '', details: { samples: [], zones, killers, drops }, zoneTitled: true } as unknown as GapRow
  const loot: LootEvent[] = [
    ...Array.from({ length: 6 }, (_, i) => ({ ts: 100 + i, item: 'Kobold Scalp', source: 'a kobold', zone: 'The Rathe Mountains' })),
    ...Array.from({ length: 7 }, (_, i) => ({ ts: 200 + i, item: 'Kobold Molar', source: 'a kobold', zone: 'The Warrens' })),
    { ts: 300, item: 'Dusty Burlap Cape', source: 'a kobold', zone: 'The Warrens' }
  ]
  const kills = { 'a kobold': { count: 137, mob: 'a kobold' } } as unknown as Parameters<typeof wikiPageText>[2]
  const killFactions = [
    { mob: 'a kobold', faction: 'Clan Kolbok', adjust: -5, raised: false, zone: 'The Warrens' },
    { mob: 'a kobold', faction: 'Heretics', adjust: 5, raised: true, zone: 'The Warrens' }
  ]
  const mobCoin = [{ mob: 'a kobold', n: 143, min: [0, 0, 0, 0], max: [0, 2, 7, 9] }]
  const text = wikiPageText(kobold, loot, kills, { killFactions, mobCoin })
  // Its tiers folded, the row is named in one zone: the drop tally is this page's, rated over 118, not 137.
  assert.ok(text.includes("<li> {{:Kobold Scalp}} <span class='drare'>(Rare)</span> </li>") && text.includes('{{:Kobold Talon}}'), text)
  assert.ok(!text.includes('Kobold Molar') && !text.includes('Dusty Burlap'), text)
  assert.ok(!text.includes('Clan Kolbok') && !text.includes('Heretics'), text)
  // A pair left out for its zone may be one this zone moved too: the factions stay blank, never "* None".
  assert.ok(!text.includes('* None'), text)
  assert.ok(!text.includes('MONEY DROPS'), text)
  const facts = mobFacts(kobold, loot, kills, { killFactions })
  assert.equal(facts.kills, 118)
  assert.equal(facts.credited, 0)

  // Named in a second zone of its own, the row's drop tally and death tally cannot be placed: neither is used.
  const twoZones = { ...kobold, details: { ...kobold.details, zones: { entries: [{ name: 'The Rathe Mountains', n: 120 }, { name: 'Kithicor Forest', n: 9 }], distinct: 2 } } } as unknown as GapRow
  const two = mobFacts(twoZones, [], kills, {})
  assert.deepEqual(two.loot, [])
  assert.equal(two.kills, 0)
  assert.equal(two.ownKills, 0, 'no loot seen here is no proof of none: another zone took the kills')

  // A plain row keeps every zone's factions and its coin, as before.
  const plain = wikiPageText({ ...kobold, zoneTitled: undefined } as unknown as GapRow, loot, kills, { killFactions, mobCoin })
  assert.ok(plain.includes('Clan Kolbok') && plain.includes('MONEY DROPS'), plain)
})

// Owner, 2026-11-28: "can't we map this when it drops based on the zone I'm in and the mob was killed
// in?". The engine now keeps coin, kill factions and kills per zone (gaps_coin.rs, gaps_trade.rs,
// kills.rs `zones`), so the same A kobold (Rathe Mountains) page gets its MONEY DROPS back from the Rathe
// kills alone (tiers folded), its factions at the amount the Rathe kills stated, and its rates over the
// Rathe kills; the Warrens kobolds' 0-2 gold, Clan Kolbok and 19 kills stay off it.
test('a zone-titled mob page takes its own zone\'s coin, factions and kills from the per-zone tallies', () => {
  const zones = { entries: [{ name: 'The Rathe Mountains', n: 120 }, { name: 'The Rathe Mountains 2 (Adaptive)', n: 3 }], distinct: 2 }
  // The death tally says 100; the per-zone kill count (118) wins once every kill of the name is placed.
  const killers = { entries: [{ name: 'you', n: 100 }], distinct: 1 }
  const kobold = { domain: 'mob', name: 'a kobold', kinds: ['killed'], count: 200, first: '', last: '', details: { samples: [], zones, killers }, zoneTitled: true } as unknown as GapRow
  const tiers = {}
  const kills = killIndex({ 'a kobold': { count: 137, bestTier: -1, firstTs: 1, lastTs: 2, credited: 0, display: 'a kobold', tiers, zones: { 'The Warrens': 19, 'The Rathe Mountains': 115, 'The Rathe Mountains 2 (Adaptive)': 3 } } } as KillMap)
  const mobCoin = [
    {
      mob: 'a kobold',
      n: 123,
      min: [0, 0, 0, 0],
      max: [0, 2, 7, 9],
      zones: [
        { zone: 'The Warrens', n: 20, min: [0, 0, 0, 0], max: [0, 2, 7, 9] },
        { zone: 'The Rathe Mountains', n: 100, min: [0, 0, 0, 3], max: [0, 0, 5, 8] },
        { zone: 'The Rathe Mountains 2 (Adaptive)', n: 3, min: [0, 0, 1, 1], max: [0, 0, 6, 9] }
      ]
    }
  ]
  const killFactions = [
    { mob: 'a kobold', faction: 'Clan Kolbok', n: 19, adjust: -5, raised: false, zone: 'The Warrens', zones: [{ zone: 'The Warrens', n: 19, adjust: -5, raised: false }] },
    // The name's amount over both zones is the Warrens' 5; the Rathe kills stated 3.
    {
      mob: 'a kobold',
      faction: 'Heretics',
      n: 29,
      adjust: 5,
      raised: true,
      zone: 'The Rathe Mountains',
      zones: [
        { zone: 'The Warrens', n: 19, adjust: 5, raised: true },
        { zone: 'The Rathe Mountains', n: 10, adjust: 3, raised: true }
      ]
    }
  ]
  const loot: LootEvent[] = Array.from({ length: 6 }, (_, i) => ({ ts: 100 + i, item: 'Kobold Scalp', source: 'a kobold', zone: 'The Rathe Mountains' }))
  const text = wikiPageText(kobold, loot, kills, { killFactions, mobCoin })
  assert.ok(text.includes('{{:Kobold Scalp}}'), text)
  // Rathe and its tier, folded: copper 1-9, silver 0-6, no gold.
  assert.ok(text.includes('<p><b>MONEY DROPS</b></p>'), text)
  assert.ok(text.includes('<li> 0 - 0 <span style="color:gold"><b>Golds</b></span></li>'), text)
  assert.ok(text.includes('<li> 0 - 6 <span style="color:silver"><b>Silvers</b></span></li>'), text)
  assert.ok(text.includes('<li> 1 - 9 <span style="color:#CD7F32"><b>Coppers</b></span></li>'), text)
  assert.ok(text.includes("Heretics]] <span class='oppfac'>(3)</span>"), text)
  assert.ok(!text.includes('Clan Kolbok') && !text.includes('(5)'), text)
  // Clan Kolbok's kills are elsewhere: this zone's blanks may hide a faction, so no "* None".
  assert.ok(!text.includes('* None'), text)
  const facts = mobFacts(kobold, [], kills, { killFactions, mobCoin })
  assert.equal(facts.kills, 118)
  assert.equal(facts.credited, 0)

  // A record with a kill in no zone (an archived segment from before zones were kept) cannot say which
  // kills were Rathe's: the death tally stands in. A coin entry with no zones is left out, never "none".
  const partly = killIndex({ 'a kobold': { count: 137, bestTier: -1, firstTs: 1, lastTs: 2, credited: 0, display: 'a kobold', tiers, zones: { 'The Rathe Mountains': 118 } } } as KillMap)
  assert.equal(mobFacts(kobold, [], partly, {}).kills, 100)
  const old = wikiPageText(kobold, [], partly, { mobCoin: [{ mob: 'a kobold', n: 123, min: [0, 0, 0, 0], max: [0, 2, 7, 9] }] })
  assert.ok(!old.includes('MONEY DROPS') && !old.includes('NO MONEY'), old)
  // Only another zone's coin: still no block.
  const warrensOnly = [{ ...mobCoin[0], zones: [mobCoin[0].zones[0]] }]
  assert.ok(!wikiPageText(kobold, [], kills, { mobCoin: warrensOnly }).includes('MONEY DROPS'))
  // A plain row keeps the name's whole range.
  assert.ok(wikiPageText({ ...kobold, zoneTitled: undefined } as unknown as GapRow, [], kills, { mobCoin }).includes('<li> 0 - 2 <span style="color:gold"><b>Golds</b></span></li>'))
})

// Review E3: a mob page's MONEY DROPS, in the layout of the wiki's 406 blocks, at the end of known_loot.
test('a mob page ends known_loot with MONEY DROPS, each coin least to most over the kills that paid; none seen writes none', () => {
  const coin = { mob: 'A rabid kobold', n: 2, min: [0, 0, 0, 1], max: [0, 2, 4, 9] }
  const kobold: GapRow = { domain: 'mob', name: 'a rabid kobold', kinds: [], count: 1, first: '', last: '', details: { samples: [] } }
  const loot: LootEvent[] = [{ ts: 1, item: 'Rabid Kobold Fang', source: 'a rabid kobold' }]
  const text = wikiPageText(kobold, loot, {}, { mobCoin: [coin] })
  assert.ok(
    text.includes(
      [
        '| known_loot = ',
        '',
        '<ul>',
        '<li> {{:Rabid Kobold Fang}} </li>',
        '</ul>',
        '<p><b>MONEY DROPS</b></p>',
        '<ul>',
        '<li> 0 - 0 <span style="color:#e5e4e2"><b>Platinums</b></span></li>',
        '<li> 0 - 2 <span style="color:gold"><b>Golds</b></span></li>',
        '<li> 0 - 4 <span style="color:silver"><b>Silvers</b></span></li>',
        '<li> 1 - 9 <span style="color:#CD7F32"><b>Coppers</b></span></li>',
        '</ul>',
        ''
      ].join('\n')
    ),
    text
  )
  // No coin seen: the log cannot prove "NO MONEY DROPS", so the page says nothing about money.
  const none = wikiPageText(kobold, loot, {}, {})
  assert.ok(!none.includes('MONEY'), none)
  // Coin and no loot: the block alone.
  assert.match(wikiPageText(kobold, [], {}, { mobCoin: [coin] }), /\| known_loot = \n\n<p><b>MONEY DROPS<\/b><\/p>\n<ul>\n/)
})

// Owner, 2026-10-20 (plans/DONE/2026-10-20-gaps-item-page-facts.md): every fact the game gives goes on
// the copied page. The field order and bullet shape are the wiki's own (measured on the cached
// item pages: dropsfrom, playercrafted, soldby, foraged; `* [[Tailoring]] (Trivial: 335)`).
test('a foraged, depot-stored, tradeskill item page lists the forage zones, the tradeskill and their categories', () => {
  const tally = (names: string[]): { entries: { name: string; n: number }[]; distinct: number; all: string[] } => ({
    entries: names.map((name) => ({ name, n: 1 })),
    distinct: names.length,
    all: [...names].sort()
  })
  const row: GapRow = {
    domain: 'item',
    name: 'Gray Wolf Skull',
    kinds: ['foraged', 'looted', 'failed-combine'],
    count: 4,
    first: '',
    last: '',
    details: {
      samples: [],
      zones: tally(['Qeynos Hills', 'The Rathe Mountains 2 (Adaptive)', 'Blackburrow']),
      forageZones: tally(['The Rathe Mountains 2 (Adaptive)', 'Qeynos Hills']),
      dispositions: { entries: [{ name: 'depot', n: 1 }], distinct: 1 },
      tradeskills: { entries: [{ name: 'Jewelry Making', n: 1 }], distinct: 1 }
    }
  }
  const zoneName = wikiZoneNamer(new Map([['Rathe Mountains', 5], ['Qeynos Hills', 3], ['Blackburrow', 9]]))
  assert.equal(
    wikiPageText(row, [], {}, { zoneName }),
    [
      '{{Classic Era}}',
      '<onlyinclude>{{Itempage',
      '|itemname = Gray Wolf Skull',
      '|lucy_img_ID = ',
      '|statsblock = ',
      'Size:   WT: <br>',
      'Class: <br>',
      'Race: <br>',
      '|playercrafted = ',
      '',
      '* [[Jewelry Making]]',
      '',
      '|foraged = ',
      '',
      '* [[Qeynos Hills]]',
      '* [[Rathe Mountains]]',
      '',
      '}}</onlyinclude>',
      '',
      '[[Category:Foraged]]',
      '[[Category:Player Crafted]]',
      '[[Category:Tradeskill Ingredient]]',
      '',
      '[[Category:Qeynos Hills]]',
      '[[Category:Rathe Mountains]]',
      ''
    ].join('\n'),
    'Blackburrow, where it was only looted, is no forage zone'
  )
})

test('a zone it both dropped and was foraged in is one category; an item never foraged has no |foraged', () => {
  const text = itemPage({
    name: 'Fresh Fish',
    drops: [{ zone: 'Kedge Keep', mob: 'a shark', drops: 2 }],
    soldBy: [],
    crafted: false,
    foragedIn: ['Kedge Keep']
  })
  assert.equal(text.match(/\[\[Category:Kedge Keep\]\]/g)?.length, 1)
  assert.match(text, /\|foraged = \n\n\* \[\[Kedge Keep\]\]\n/)
  assert.doesNotMatch(itemPage({ name: 'X', drops: [], soldBy: [], crafted: true }), /foraged|playercrafted|Tradeskill Ingredient/)
})

// A combine's by-product (the Bottle a failed brew hands back) is an item the log proved and nothing
// more: its page claims no Player Crafted, whatever the engine filed beside it.
test('a by-product row is not a crafted page', () => {
  const row = { domain: 'item', name: 'Empty Bottle', kinds: ['by-product'], count: 4, first: '', last: '', details: { samples: [] } } as GapRow
  const text = wikiPageText(row, [], {}, {})
  assert.ok(text.includes('|itemname = Empty Bottle\n'), text)
  assert.doesNotMatch(text, /Player Crafted|playercrafted/)
  // The same item also made by a recipe is crafted on that line's word, not the by-product's.
  assert.ok(wikiPageText({ ...row, kinds: ['by-product', 'crafted'] }, [], {}, {}).includes('[[Category:Player Crafted]]'))
})

test('AN ITEM SEEN ONLY IN A CAPTURE OR THE BAGS IS NOT READY UNTIL SOMETHING SAYS WHERE IT COMES FROM (owner, 2026-10-24)', () => {
  const captured = { domain: 'item', name: 'Burning Fighters Blade', kinds: ['captured'], count: 1, first: '', last: '', details: {} } as unknown as GapRow
  const shots = { itemShots: { 'Burning Fighters Blade': { statsblock: 'DMG: 9<br>' } } }
  assert.ok(stillNeeded(captured, [], {}, shots).some((n) => n.startsWith('where it comes from')))
  const looted = { ...captured, kinds: ['looted'] } as GapRow
  assert.deepEqual(stillNeeded(looted, [], {}, shots), [])
})

test('a copied loot line carries the rarity word but never a rate: the wiki drop database writes the percent (owner, 2026-11-23)', () => {
  assert.equal(lootLine('Bone Chips', 8, 20), "<li> {{:Bone Chips}} <span class='drare'>(Uncommon)</span> </li>")
  assert.equal(groupLine('Rusty Weapons', 2, 20), "<li> [[Rusty Weapons]] <span class='drare'>(Rare)</span> </li>")
  assert.equal(lootLine('Bone Chips', 3, 5), '<li> {{:Bone Chips}} </li>')
  for (const line of [lootLine('Ale', 1, 50), groupLine('Rusty Weapons', 50, 50)]) assert.doesNotMatch(line, /ddb|Overall|%/)
})
