// A quest step's spot for the copy-a-waypoint icon (owner, 2026-12-03: "i need a little map icon to click
// and copy the /way x,y,z for npc/turnin/steps etc in the overlay"): which rows get one and from what
// (src/shared/quests/questWay.ts), that the spot survives the payload (questOverlay.ts), and the line and
// note the overlay copies (src/renderer/src/overlay/questWayCopy.ts over features/maps/waypoint.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { buildQuestOverlayPayload, parseQuestOverlay, questOverlayRows, type QuestOverlayRow } from '../src/shared/quests/questOverlay'
import { questNodeWay, withQuestOverlayWays, type QuestWayData } from '../src/shared/quests/questWay'
import { NO_MARKS } from '../src/shared/quests/questMarks'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestDetailIndex, type QuestItemIndex, type QuestNpcIndex } from '../src/shared/quests/types'
import { spotAtLoc, waypointFor } from '../src/renderer/src/features/maps/waypoint'
import { questWayNote, questWaySpot } from '../src/renderer/src/overlay/questWayCopy'
import { catalog, details as baseDetails, input, items as baseItems, npcs as baseNpcs, torrid, zimel, ZIMEL } from './questsGraphFixtures.mts'

function node(n: Partial<QuestGraphNode> & Pick<QuestGraphNode, 'key' | 'kind'>): QuestGraphNode {
  return { state: 'todo', depth: 0, col: 0, need: 1, have: 0, qs: [], own: [], kids: [], kidCounts: [], parents: [], missing: 0, expandable: false, open: false, lines: ['', '', ''], verb: n.key, ...n }
}

function data(o: { details?: QuestDetailIndex; items?: QuestItemIndex; npcs?: QuestNpcIndex } = {}): QuestWayData {
  return { details: o.details ?? {}, items: o.items ?? {}, npcs: o.npcs ?? {}, byPage: catalog }
}

const GRIMROT = { zones: ['Southern Karana'], loc: { y: 1377, x: 1172 } }

test('an NPC step (hand-in, talk, kill) takes the NPC at its mob page spot', () => {
  const d = data({ npcs: { 'Lord Grimrot': GRIMROT } })
  for (const kind of ['hand', 'talk', 'kill'] as const) {
    const way = questNodeWay(node({ key: kind, kind, npc: 'Lord Grimrot', zone: 'The Southern Plains of Karana' }), d)
    assert.deepEqual(way, { who: 'Lord Grimrot', y: 1377, x: 1172, from: 'npc' }, kind)
  }
  // a stated height rides along
  const high = data({ npcs: { 'Jotayi Ibupran': { zones: ['Paineel'], loc: { y: 726, x: 856, z: -54 } } } })
  assert.equal(questNodeWay(node({ key: 'j', kind: 'hand', npc: 'Jotayi Ibupran' }), high)?.z, -54)
})

test("an NPC's spot is offered only in its main zone: a step in another of its zones gets none", () => {
  const d = data({ npcs: { Wanderer: { zones: ['North Freeport', 'West Freeport'], loc: { y: 1, x: 2 } } } })
  assert.equal(questNodeWay(node({ key: 'a', kind: 'hand', npc: 'Wanderer', zone: 'North Freeport' }), d)?.from, 'npc')
  assert.equal(questNodeWay(node({ key: 'b', kind: 'hand', npc: 'Wanderer', zone: 'West Freeport' }), d), undefined)
  // an unknown zone does not block it
  assert.equal(questNodeWay(node({ key: 'c', kind: 'hand', npc: 'Wanderer' }), d)?.from, 'npc')
})

test("the page's own step position wins, then the quest page's giver position, then the mob page", () => {
  const steps = [{ id: 's1', order: 0, kind: 'give' as const, text: 'Give it', npc: 'Kalatrina Plossen', loc: { y: 5, x: 6, z: 7 } }]
  const npcs = { 'Kalatrina Plossen': { zones: ['North Qeynos'], loc: { y: 100, x: 200 } } }
  const withStep = data({ details: { [ZIMEL]: { steps, giverLoc: { y: 50, x: 60 } } }, npcs })
  const n = node({ key: 'k', kind: 'hand', npc: 'Kalatrina Plossen', step: { page: ZIMEL, id: 's1' }, own: [ZIMEL] })
  assert.deepEqual(questNodeWay(n, withStep), { who: 'Kalatrina Plossen', y: 5, x: 6, z: 7, from: 'step' })
  // no step position: the giver's (Kalatrina is Zimel's giver in the fixture catalog)
  const giver = data({ details: { [ZIMEL]: { giverLoc: { y: 50, x: 60 } } }, npcs })
  assert.deepEqual(questNodeWay({ ...n, step: undefined }, giver), { who: 'Kalatrina Plossen', y: 50, x: 60, from: 'giver' })
  // the giver position is the giver's only: another NPC of the quest takes its own mob page spot
  const other = data({ details: { [ZIMEL]: { giverLoc: { y: 50, x: 60 } } }, npcs: { ...npcs, 'Brother Hayle': { zones: ['Splitpaw Lair'], loc: { y: 382, x: 329 } } } })
  assert.equal(questNodeWay(node({ key: 'h', kind: 'hand', npc: 'Brother Hayle', own: [ZIMEL] }), other)?.from, 'npc')
  // neither: the mob page
  assert.equal(questNodeWay({ ...n, step: undefined }, data({ npcs }))?.from, 'npc')
})

test('an item takes the mob or vendor it comes from, else that source row, else the one stated source in its zone', () => {
  const npcs = { 'Lady Vox': { zones: ['Permafrost'], loc: { y: 857, x: -262 } } }
  const items: QuestItemIndex = {
    Book: { sources: [{ kind: 'dropped', from: 'Lady Vox', zone: 'Permafrost' }] },
    Ore: { sources: [{ kind: 'dropped', from: 'a rock', zone: 'Butcherblock Mountains', loc: { y: 10, x: 20 } }] },
    Herb: { sources: [{ kind: 'groundSpawn', zone: 'Misty Thicket', loc: { y: 30, x: 40 } }] },
    Two: { sources: [{ kind: 'groundSpawn', zone: 'Misty Thicket', loc: { y: 1, x: 1 } }, { kind: 'groundSpawn', zone: 'Misty Thicket', loc: { y: 2, x: 2 } }] }
  }
  const d = data({ npcs, items })
  assert.deepEqual(questNodeWay(node({ key: 'b', kind: 'item', item: 'Book', from: 'Lady Vox', zone: 'Permafrost' }), d), { who: 'Lady Vox', y: 857, x: -262, from: 'npc' })
  assert.deepEqual(questNodeWay(node({ key: 'o', kind: 'item', item: 'Ore', from: 'a rock', zone: 'Butcherblock Mountains' }), d), { who: 'a rock', y: 10, x: 20, from: 'source' })
  assert.deepEqual(questNodeWay(node({ key: 'h', kind: 'item', item: 'Herb', zone: 'Misty Thicket' }), d), { who: 'Herb', y: 30, x: 40, from: 'source' })
  // two stated spots and no source named: which one is not known, so none
  assert.equal(questNodeWay(node({ key: 't', kind: 'item', item: 'Two', zone: 'Misty Thicket' }), d), undefined)
  // a stated source in another zone is not this step's
  assert.equal(questNodeWay(node({ key: 'h2', kind: 'item', item: 'Herb', zone: 'Qeynos Hills' }), d), undefined)
})

test('a faction gate, a coin, a sub-quest and a step whose target states no spot get none (no icon)', () => {
  const d = data({ npcs: { 'Lord Grimrot': GRIMROT, 'Inte Akera': { zones: ['Plane of Sky'] } } })
  assert.equal(questNodeWay(node({ key: 'g', kind: 'gate', npc: 'Lord Grimrot' }), d), undefined)
  assert.equal(questNodeWay(node({ key: 'c', kind: 'coin', coin: '500 platinum' }), d), undefined)
  assert.equal(questNodeWay(node({ key: 'q', kind: 'quest', quest: ZIMEL }), d), undefined)
  assert.equal(questNodeWay(node({ key: 'i', kind: 'hand', npc: 'Inte Akera' }), d), undefined)
  assert.equal(questNodeWay(node({ key: 'o', kind: 'other', text: 'Invis and run up to the Windmill' }), d), undefined)
  assert.equal(questNodeWay(node({ key: 'u', kind: 'hand', npc: 'Nobody Listed' }), d), undefined)
})

test('the overlay rows carry a spot exactly where the data states one, and a stale one is dropped', () => {
  const npcs = { ...baseNpcs, 'Altunic Jartin': { zones: ['East Commonlands'], loc: { y: 120, x: -340 } }, 'Luxio Nulsis': { zones: ['East Freeport'], loc: { y: -133, x: -249, z: -95 } } }
  const g = buildQuestGraph(
    input([zimel, torrid], { details: baseDetails, items: baseItems, npcs, inPlan: new Set([zimel.page, torrid.page]), progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page, torrid.page] }, evidence: EMPTY_QUEST_EVIDENCE })
  )
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [] })
  const d = { details: baseDetails, items: baseItems, npcs, byPage: catalog }
  const stale = rows.map((r) => ({ ...r, way: { who: 'old', y: 0, x: 0, from: 'npc' as const } }))
  const out = withQuestOverlayWays(stale, g, d)
  const withWay = out.filter((r) => r.way !== undefined)
  assert.deepEqual(withWay.map((r) => r.way?.who).sort(), ['Altunic Jartin', 'Luxio Nulsis'])
  assert.ok(out.every((r) => r.way?.who !== 'old'), 'a spot the data no longer states is not kept')
  assert.deepEqual(out.find((r) => r.way?.who === 'Luxio Nulsis')?.way, { who: 'Luxio Nulsis', y: -133, x: -249, z: -95, from: 'npc' })
})

const row = (r: Partial<QuestOverlayRow> & { key: string }): QuestOverlayRow => ({ verb: r.key, quests: [], state: 'todo', marks: NO_MARKS, lacks: [], box: null, ...r })

test('the spot crosses to the overlay window whole, and a broken one is left off', () => {
  const good = row({ key: 'a', way: { who: 'Lord Grimrot', y: 1377, x: 1172, from: 'npc' } })
  const high = row({ key: 'b', way: { who: 'Luxio Nulsis', y: -133, x: -249, z: -95, from: 'giver' } })
  const raw = JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows: [good, high] }))
  const back = parseQuestOverlay(raw)
  assert.deepEqual(back.rows.map((r) => r.way), [good.way, high.way])
  const broken = JSON.stringify({
    loaded: true,
    plan: 1,
    rows: [
      { key: 'n1', verb: 'v', way: { who: '', y: 1, x: 2, from: 'npc' } },
      { key: 'n2', verb: 'v', way: { who: 'X', y: '1', x: 2, from: 'npc' } },
      { key: 'n3', verb: 'v', way: { who: 'X', y: 1, x: 2, from: 'guess' } },
      { key: 'n4', verb: 'v', way: { who: 'X', y: 1, x: 2, z: 'high', from: 'step' } }
    ]
  })
  const rows = parseQuestOverlay(broken).rows
  assert.deepEqual(
    rows.map((r) => r.way),
    [undefined, undefined, undefined, { who: 'X', y: 1, x: 2, from: 'step' }]
  )
})

test("the copied line is the Zone & loot overlay's: /waypoint in /loc order, the height only when stated", () => {
  assert.equal(waypointFor(questWaySpot({ who: 'Lord Grimrot', y: 1377, x: 1172, from: 'npc' })).line, '/waypoint 1377, 1172')
  assert.equal(waypointFor(questWaySpot({ who: 'Jotayi Ibupran', y: 726, x: 856, z: -54, from: 'npc' })).line, '/waypoint 726, 856, -54')
  // the NPC rides along, so the player's own /loc beside it can give a height (resolveWaypoint)
  assert.equal(questWaySpot({ who: 'Lord Grimrot', y: 1377, x: 1172, from: 'npc' }).mob, 'Lord Grimrot')
  // the same conversion the Zone & loot overlay's spot takes (mapFromLoc), no height made up
  assert.deepEqual(spotAtLoc({ ns: 613, ew: 51 }), { x: -51, y: -613 })
})

test('the note after a copy names the line, whom and where, and the height note', () => {
  assert.equal(
    questWayNote({ ok: true, line: '/waypoint 1377, 1172', from: 'unknown', who: 'Lord Grimrot', zone: 'The Southern Plains of Karana' }),
    'Copied /waypoint 1377, 1172 (Lord Grimrot, The Southern Plains of Karana). Height unknown.'
  )
  assert.equal(questWayNote({ ok: true, line: '/waypoint 726, 856, -54', from: 'stated', who: 'Jotayi Ibupran' }), 'Copied /waypoint 726, 856, -54 (Jotayi Ibupran)')
  assert.equal(questWayNote({ ok: false, line: '/waypoint 1, 2', from: 'stated', who: 'X' }), 'The clipboard refused: /waypoint 1, 2')
})
