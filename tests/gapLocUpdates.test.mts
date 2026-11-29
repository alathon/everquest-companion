// An NPC page with no spawn point and the player's own /loc beside it (owner, 2026-11-28: "let's make
// sure any missing data points we notify the user to get/gather"): a Merchants or Mobs Update page row
// whose Copy fills the page's empty location (src/shared/gapLocUpdates.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locUpdateRows } from '../src/shared/gapLocUpdates'
import { deriveGaps } from '../src/shared/gapDerive'
import { gapJob, jobCaption } from '../src/shared/gapJob'
import { updateWhy } from '../src/shared/gapUpdateWhy'
import { gapActions, type GapsSnap } from '../src/shared/gaps'
import { stillNeeded, wikiPageText } from '../src/shared/wikiPage'
import { mergeMobPage } from '../src/shared/gapPageMerge'
import type { MobEntry } from '../src/shared/mobTypes'

const catalog = [
  { page: 'Scribe Noglleg', name: 'Scribe Noglleg', zones: ['The Rathe Mountains'], merchant: true },
  { page: 'Merchant Placed', name: 'Merchant Placed', zones: ['The Rathe Mountains'], merchant: true, loc: [{ ns: 1, ew: 2 }] },
  { page: 'Bilbis Briar', name: 'Bilbis Briar', zones: ['Rivervale'] },
  { page: 'Twin (Qeynos)', name: 'Twin', zones: ['North Qeynos'], merchant: true },
  { page: 'Twin (Freeport)', name: 'Twin', zones: ['West Freeport'], merchant: true },
  { page: 'A kobold (Rathe Mountains)', name: 'a kobold', zones: ['The Rathe Mountains'] }
] as unknown as MobEntry[]

const at = (mob: string, zone: string, points: number[][] = [[-2054, 1941, 2]]): { mob: string; zone: string; points: number[][] } => ({ mob, zone, points })

test('a merchant or named NPC page with no spawn point, placed by the log, is an Update page row; nothing is guessed', () => {
  const rows = locUpdateRows(
    [
      at('Scribe Noglleg', 'The Rathe Mountains'),
      at('Merchant Placed', 'The Rathe Mountains'),
      at('Bilbis Briar', 'Rivervale'),
      // Two pages of the name: the /loc's zone picks one; a zone neither names picks none.
      at('Twin', 'West Freeport'),
      at('Twin', 'Oasis of Marr'),
      // An article-led mob's points are wherever the player met one.
      at('a kobold', 'The Rathe Mountains'),
      // No page at all, or no point kept: no row.
      at('Unknown Fellow', 'Rivervale'),
      at('Scribe Noglleg', 'The Rathe Mountains', [])
    ],
    catalog,
    () => false
  )
  assert.deepEqual(
    rows.map((r) => [r.domain, r.name, r.locUpdate?.page]),
    [
      ['merchant', 'Scribe Noglleg', 'Scribe Noglleg'],
      ['mob', 'Bilbis Briar', 'Bilbis Briar'],
      ['merchant', 'Twin', 'Twin (Freeport)']
    ]
  )
  // The page names its zone, and the /loc was elsewhere: another NPC of the name.
  assert.deepEqual(locUpdateRows([at('Bilbis Briar', 'Misty Thicket')], catalog, () => false), [])
  // A name the engine already serves a row for keeps that row alone.
  assert.deepEqual(locUpdateRows([at('Scribe Noglleg', 'The Rathe Mountains')], catalog, (d, n) => d === 'merchant' && n === 'Scribe Noglleg'), [])
})

test('the row is an update that says why, asks for nothing more, and its Copy fills the empty location', () => {
  const [row] = locUpdateRows([at('Scribe Noglleg', 'The Rathe Mountains', [[-2054, 1941, 2], [-2056, 1985, 2]])], catalog, () => false)
  assert.equal(gapJob(row), 'update')
  const [chip] = gapActions(row, 'unchecked')
  assert.equal(chip.label, 'Add location to page')
  assert.ok(chip.href?.includes('Scribe_Noglleg') && chip.href.includes('action=edit'), chip.href)
  assert.deepEqual(updateWhy(row), [chip.why])
  assert.ok(chip.why.includes('(-2054, 1941, 2), (-2056, 1985, 2)') && chip.why.includes('The Rathe Mountains'), chip.why)
  assert.deepEqual(stillNeeded(row, [], {}), [])
  const mobLocs = [{ mob: 'Scribe Noglleg', points: [[-2054, 1941, 2], [-2056, 1985, 2]] }]
  const draft = wikiPageText(row, [], {}, { mobLocs })
  const live = '{{MerchantPage\n| name              = Scribe Noglleg\n| zone              = [[The Rathe Mountains]]\n| location          = \n| items_sold = \n\n{{:Bone Chips}}\n}}\n[[Category:Merchants]]'
  const merged = mergeMobPage(live, draft)
  assert.ok(merged.filled.includes('location'), JSON.stringify(merged))
  assert.ok(merged.text.includes('(-2054, 1941), (-2056, 1985)') && merged.text.includes('{{:Bone Chips}}'), merged.text)
})

test('the derivation joins the location rows into Merchants and Mobs and counts them as updates', () => {
  const engine = {
    rows: [{ domain: 'merchant', name: 'Zok Zribb', kinds: ['sold'], count: 1, first: '', last: '', details: { samples: [] } }],
    totals: { merchant: 1 },
    seen: {},
    mobLocs: [at('Scribe Noglleg', 'The Rathe Mountains'), at('Bilbis Briar', 'Rivervale')]
  } as unknown as GapsSnap
  const snap = deriveGaps(engine, { loot: [], kills: {}, cons: [] }, { catalog, groups: {}, aliases: {} })
  assert.deepEqual(snap.rows.filter((r) => r.locUpdate !== undefined).map((r) => `${r.domain}|${r.name}`), ['merchant|Scribe Noglleg', 'mob|Bilbis Briar'])
  assert.equal(jobCaption(snap, 'merchant', { zone: null, hidden: () => false }), '1 missing · 1 to update')
  assert.equal(snap.totals.mob, 1)
})
