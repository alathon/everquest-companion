// Con levels kept for every mob (owner, 2026-11-28: "if I con something we should store details about
// its level range") and the rows they make: an NPC page with no level gets "Add level to page", whose
// Copy fills only the empty level; a named NPC's page with no spawn point and no /loc of the player's
// gets a "Needs a look" row with no Copy (src/shared/gapLevelUpdates.ts, gaps_cons.rs).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GENERIC_MIN_CONS, npcPageRows } from '../src/shared/gapLevelUpdates'
import { deriveGaps } from '../src/shared/gapDerive'
import { gapJob } from '../src/shared/gapJob'
import { updateWhy } from '../src/shared/gapUpdateWhy'
import { gapActions, type GapsSnap } from '../src/shared/gaps'
import { stillNeeded, wikiPageText } from '../src/shared/wikiPage'
import { mergeMobPage } from '../src/shared/gapPageMerge'
import { joinMobCons, type MobCon } from '../src/shared/zoneTallies'
import { mergeGaps } from '../src/shared/logArchive/mergeGaps'
import type { MobEntry } from '../src/shared/mobTypes'

const catalog = [
  { page: 'Bilbis Briar', name: 'Bilbis Briar', zones: ['Rivervale'], loc: [{ ns: 1, ew: 2 }] },
  { page: 'Scribe Noglleg', name: 'Scribe Noglleg', zones: ['The Rathe Mountains'], merchant: true, level: '?' },
  { page: 'Leveled Larry', name: 'Leveled Larry', zones: ['Rivervale'], level: '12', loc: [{ ns: 1, ew: 2 }] },
  { page: 'Lost Larry', name: 'Lost Larry', zones: ['Rivervale'], level: '12' },
  { page: 'A kobold (Rathe Mountains)', name: 'a kobold', zones: ['The Rathe Mountains'] },
  { page: 'Twin (Qeynos)', name: 'Twin', zones: ['North Qeynos'] }
] as unknown as MobEntry[]

/** One (mob, zone) tally: a level or `[min, max]`, its cons (1) and whether a con said rare. */
const con = (mob: string, zone: string, levels: number | [number, number], more: { n?: number; rare?: boolean } = {}): MobCon => {
  const [min, max] = typeof levels === 'number' ? [levels, levels] : levels
  return { mob, zone, min, max, n: more.n ?? 1, ...(more.rare === true ? { rare: true as const } : {}) }
}
const at = (mob: string, zone: string): { mob: string; zone: string; points: number[][] } => ({ mob, zone, points: [[-2054, 1941, 2]] })
const shape = (rows: ReturnType<typeof npcPageRows>): string[][] =>
  rows.map((r) => [r.domain, r.name, r.levelUpdate === undefined ? '-' : `${String(r.levelUpdate.min)}-${String(r.levelUpdate.max)}`, r.locUpdate === undefined ? '-' : 'loc', r.lookHint === undefined ? '-' : 'look', (r.lookFor ?? []).join('; ')])

test('A NAMED NPC PAGE WITH NO LEVEL IS AN "ADD LEVEL" ROW FROM ONE CON; A GENERIC MOB NEEDS SEVERAL; A STATED LEVEL NEEDS NOTHING', () => {
  const rows = npcPageRows(
    [],
    [
      con('Bilbis Briar', 'Rivervale', 14),
      // Tiers of one zone are one tally.
      con('Bilbis Briar', 'Rivervale 4 (Refined)', 15),
      // An Adaptive tier is levelled to the player: left out.
      con('Bilbis Briar', 'Rivervale 2 (Adaptive)', 30),
      con('Leveled Larry', 'Rivervale', 12),
      con('a kobold', 'The Rathe Mountains', [2, 4], { n: GENERIC_MIN_CONS }),
      // Two pages of the name: the con's zone picks none here.
      con('Twin', 'Oasis of Marr', 30)
    ],
    catalog,
    () => false
  )
  assert.deepEqual(shape(rows), [
    ['mob', 'Bilbis Briar', '14-15', '-', '-', ''],
    ['mob', 'a kobold', '2-4', '-', '-', '']
  ])
  assert.equal(rows[1].levelUpdate?.generic, true)
  assert.deepEqual(npcPageRows([], [con('a kobold', 'The Rathe Mountains', 3, { n: GENERIC_MIN_CONS - 1 })], catalog, () => false), [], 'too few cons of a generic mob')
  assert.deepEqual(shape(npcPageRows([], [con('a kobold', 'The Rathe Mountains', 9, { rare: true })], catalog, () => false)), [['mob', 'a kobold', '9-9', '-', '-', 'location (/loc beside a kobold, then hail it)']], 'a rare creature is named')
  assert.deepEqual(npcPageRows([], [con('Bilbis Briar', 'Rivervale', 14)], catalog, (d, n) => d === 'mob' && n === 'Bilbis Briar'), [], 'a name the engine serves keeps its own row')
})

test('THE LOOK ASKS: NO SPAWN POINT AND NO /LOC IS A ROW WITH NO COPY; A LOCATION ROW TAKES ITS LEVEL OR ASKS FOR A CON', () => {
  // Lost Larry states a level and no spawn point, was conned and never placed: the look row.
  const look = npcPageRows([], [con('Lost Larry', 'Rivervale', 12)], catalog, () => false)
  assert.deepEqual(shape(look), [['mob', 'Lost Larry', '-', '-', 'look', 'location (/loc beside Lost Larry, then hail it)']])
  assert.equal(gapJob(look[0]), 'update')
  const [chip] = gapActions(look[0], 'unchecked')
  assert.equal(chip.label, 'Needs a look')
  assert.ok(chip.why.includes('no /loc beside Lost Larry') && chip.why.includes('/loc, then hail'), chip.why)
  assert.deepEqual(stillNeeded(look[0], [], {}), ['location (/loc beside Lost Larry, then hail it)'])
  // A placed merchant with no level: one row, location and level both, its Copy fills both.
  const both = npcPageRows([at('Scribe Noglleg', 'The Rathe Mountains')], [con('Scribe Noglleg', 'The Rathe Mountains', 40)], catalog, () => false)
  assert.deepEqual(shape(both), [['merchant', 'Scribe Noglleg', '40-40', 'loc', '-', '']])
  assert.equal(gapActions(both[0], 'unchecked')[0].label, 'Add location and level to page')
  const draft = wikiPageText(both[0], [], {})
  assert.ok(draft.includes('| level             = 40') && draft.includes('| location          = (-2054, 1941)\n'), `the page takes two numbers a point: ${draft}`)
  // Placed and never conned: the location row asks for a con.
  const asks = npcPageRows([at('Scribe Noglleg', 'The Rathe Mountains')], [], catalog, () => false)
  assert.deepEqual(shape(asks), [['merchant', 'Scribe Noglleg', '-', 'loc', '-', 'level (/con Scribe Noglleg)']])
  assert.deepEqual(stillNeeded(asks[0], [], {}), ['level (/con Scribe Noglleg)'])
})

test("THE LEVEL ROW SAYS WHY, AND ITS COPY FILLS ONLY THE PAGE'S EMPTY LEVEL", () => {
  const [row] = npcPageRows([], [con('Bilbis Briar', 'Rivervale', [14, 15], { n: 2 })], catalog, () => false)
  const [chip] = gapActions(row, 'unchecked')
  assert.equal(chip.label, 'Add level to page')
  assert.ok(chip.href?.includes('Bilbis_Briar') && chip.href.includes('action=edit'), chip.href)
  assert.deepEqual(updateWhy(row), [chip.why])
  assert.ok(chip.why.includes('14-15') && chip.why.includes('Rivervale'), chip.why)
  assert.deepEqual(stillNeeded(row, [], {}), [])
  // The player's loot and kills are on hand, and still only the level is filled.
  const draft = wikiPageText(row, [{ ts: 1, item: 'Rusty Dagger', source: 'Bilbis Briar', zone: 'Rivervale' }], {}, { mobLocs: [{ mob: 'Bilbis Briar', points: [[1, 2, 3]] }] })
  const live = '{{Namedmobpage\n| name              = Bilbis Briar\n| level             = \n| zone              = [[Rivervale]]\n| location          = \n| known_loot = \n}}'
  const merged = mergeMobPage(live, draft)
  assert.deepEqual(merged.filled, ['level'])
  assert.ok(merged.text.includes('| level             = 14-15'), merged.text)
  assert.deepEqual(mergeMobPage(live.replace('level             = ', 'level             = 13'), draft).filled, [], 'a stated level is never written over')
})

test('THE ARCHIVE AND ALL CHARACTERS JOIN CON LEVELS PER (MOB, ZONE): RANGE WIDENED, CONS ADDED, RARE KEPT', () => {
  assert.deepEqual(joinMobCons([con('a kobold', 'The Warrens', [3, 5], { n: 2 })], [con('A kobold', 'the warrens', [2, 4], { n: 3, rare: true }), con('a kobold', 'Rivervale', 1)]), [
    { mob: 'a kobold', zone: 'The Warrens', min: 2, max: 5, n: 5, rare: true },
    con('a kobold', 'Rivervale', 1)
  ])
  const snap = (mobCons?: MobCon[]): unknown => ({ rows: [], totals: {}, seen: {}, ...(mobCons === undefined ? {} : { mobCons }) })
  const merged = mergeGaps(snap(), snap([con('Bilbis Briar', 'Rivervale', 14)])) as { mobCons: MobCon[] }
  assert.deepEqual(merged.mobCons, [con('Bilbis Briar', 'Rivervale', 14)], 'a state from before con levels adds none')
})

test('THE DERIVATION JOINS THE LEVEL ROWS INTO MOBS AND MERCHANTS', () => {
  const engine = { rows: [], totals: {}, seen: {}, mobCons: [con('Bilbis Briar', 'Rivervale', 14)] } as unknown as GapsSnap
  const snap = deriveGaps(engine, { loot: [], kills: {}, cons: [] }, { catalog, groups: {}, aliases: {} })
  assert.deepEqual(snap.rows.map((r) => `${r.domain}|${r.name}|${r.levelUpdate?.page ?? ''}`), ['mob|Bilbis Briar|Bilbis Briar'])
  assert.equal(snap.totals.mob, 1)
})
