// The quest overlay (plan D30: "LIST VIEW only and very very simple, but have all the icons"; "sort by
// what's next, or, what's closest zone, and have a ready"): the rows the main window writes
// (shared/quests/questOverlay.ts), how far each zone is (questOverlayZones.ts), the two switches
// (questOverlayView.ts), the tick round trip, and the knob the store keeps.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import {
  questConcurrentKey,
  questWikiDeletedPages,
  EMPTY_QUEST_OVERLAY,
  QUEST_OVERLAY_RECENT_MAX,
  buildQuestOverlayPayload,
  parseQuestOverlay,
  parseQuestOverlayTick,
  questOverlayRecent,
  questOverlayRows,
  questOverlayTickRequest,
  questOverlayTickWrite,
  type QuestOverlayRow
} from '../src/shared/quests/questOverlay'
import {
  questOverlayEmptyText,
  questOverlayHiddenText,
  questOverlayMissing,
  questOverlayRowReady,
  questOverlayRowUnknown,
  questOverlayStripe,
  questOverlayTail,
  questOverlayView,
  questFocusRows,
  readQuestOverlayKnobs,
  readQuestOverlaySort
} from '../src/shared/quests/questOverlayView'
import { questOverlayHere, withQuestOverlayHops } from '../src/shared/quests/questOverlayZones'
import { questOpenSteps } from '../src/shared/quests/questReady'
import { NO_MARKS } from '../src/shared/quests/questMarks'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestDetailIndex, type QuestStep } from '../src/shared/quests/types'
import type { ZoneGraph } from '../src/shared/zoneTravel'
import { applyQuestOverlayKnobs } from '../src/main/storeSkyQuestsKnob'
import type { OverlayConfig } from '../src/shared/types'
import { details as baseDetails, input, npcs as baseNpcs, torrid, zimel, zimelSteps, ZIMEL } from './questsGraphFixtures.mts'

const marked: QuestStep[] = zimelSteps.map((s) => {
  if (s.id === 'willia') return { ...s, factions: [{ faction: 'Knights of Truth', up: false, amount: -5, from: 'mob' as const }], warn: 'kills anyone in wolf form' }
  if (s.id === 'xicotl') return { ...s, factions: [{ faction: 'Knights of Truth', up: false, amount: -2 }] }
  return s
})
const details: QuestDetailIndex = { ...baseDetails, [ZIMEL]: { steps: marked, stepsFrom: 'checklist' } }
const npcs = { ...baseNpcs, 'Altunic Jartin': { zones: ['East Commonlands'], loc: { y: 120, x: -340 } } }

function graph(o: { held?: Record<string, number>; ticks?: Record<string, boolean>; standings?: Record<string, string> } = {}) {
  return buildQuestGraph(
    input([zimel, torrid], {
      details,
      npcs,
      inPlan: new Set([zimel.page, torrid.page]),
      progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page, torrid.page], ticks: o.ticks ?? {} },
      evidence: { ...EMPTY_QUEST_EVIDENCE, held: o.held ?? {}, standings: o.standings ?? {} }
    })
  )
}

function rows(o: Parameters<typeof graph>[0] = {}, recent: string[] = []): QuestOverlayRow[] {
  const g = graph(o)
  return questOverlayRows({ graph: g, standings: o.standings ?? {}, ticks: o.ticks ?? {}, full: false, loading: false, npcs, recent })
}

const row = (r: Partial<QuestOverlayRow> & { key: string }): QuestOverlayRow => ({ verb: r.key, quests: [], state: 'todo', marks: NO_MARKS, lacks: [], box: null, ...r })

test('the rows are the plan\'s open steps in "what is next" order, each with its Done box', () => {
  const g = graph()
  const list = rows()
  assert.deepEqual(
    list.map((r) => r.key),
    questOpenSteps(g, {}).map((s) => s.key),
    'the overlay lists what the tab calls open, in the same order'
  )
  assert.ok(list.every((r) => r.state !== 'done'))
  const first = list.findIndex((r) => r.state === 'todo')
  assert.ok(list.slice(first).every((r) => r.state === 'todo'), 'ready steps first')
  const withBox = list.filter((r) => r.box !== null)
  assert.ok(withBox.length > 0 && withBox.every((r) => r.box?.checked === false && r.box.next === true), 'an open step ticks to done')
})

test('a row carries the count only where one is needed or some is held, short when below the need', () => {
  const list = rows({ held: { "drom's champagne": 2 } })
  const champagne = list.find((r) => r.verb.includes("Drom's Champagne") && r.count !== undefined)
  assert.ok(champagne, 'the champagne step shows a count')
  assert.equal(champagne.count, '2 / 4')
  assert.equal(champagne.short, true)
  const full = rows({ held: { "drom's champagne": 4 } }).find((r) => r.key === champagne.key)
  assert.equal(full?.short, undefined, 'four of four is not short')
})

test("the NPC's spot rides on the row when the data has one", () => {
  const altunic = rows().find((r) => r.verb.includes('Altunic'))
  assert.equal(altunic?.npc, 'Altunic Jartin (120, -340)')
  assert.equal(altunic?.zone, 'East Commonlands', 'the NPC\'s zone stands in for a step with none of its own')
})

test('a step ticked from the overlay stays on, struck, until the overlay closes; its box takes the tick back', () => {
  const open = rows()
  const target = open.find((r) => r.box !== null)
  assert.ok(target?.box)
  const ticks = Object.fromEntries(target.box.keys.map((k) => [k, true]))
  const after = rows({ ticks }, [target.key])
  const done = after.find((r) => r.key === target.key)
  assert.equal(done?.state, 'done')
  assert.equal(after.at(-1)?.key, target.key, 'done rows come last')
  assert.deepEqual({ checked: done?.box?.checked, next: done?.box?.next }, { checked: true, next: null })
  assert.equal(rows({ ticks }).some((r) => r.key === target.key), false, 'not ticked here: a done step is not listed')
})

test('the recent list keeps the newest few and drops an untick', () => {
  let r: string[] = []
  for (let i = 0; i < QUEST_OVERLAY_RECENT_MAX + 2; i++) r = questOverlayRecent(r, `k${String(i)}`, true)
  assert.equal(r.length, QUEST_OVERLAY_RECENT_MAX)
  assert.equal(r.at(-1), `k${String(QUEST_OVERLAY_RECENT_MAX + 1)}`)
  assert.deepEqual(questOverlayRecent(['a', 'b'], 'a', false), ['b'])
})

test('marked rows: a danger beats a faction lowered for the stripe; an unmarked step has none', () => {
  const list = rows()
  const willia = list.find((r) => r.verb.includes('Guard Willia') || r.marks.danger !== undefined)
  assert.equal(willia === undefined ? null : questOverlayStripe(willia.marks), 'danger')
  const xicotl = list.find((r) => r.marks.hurts.length > 0 && r.marks.danger === undefined)
  assert.equal(xicotl === undefined ? null : questOverlayStripe(xicotl.marks), 'hurts')
  assert.equal(questOverlayStripe(NO_MARKS), null)
})

test('Ready: a known lack hides the row; an unknown alone keeps it, with its "?"; done rows stay', () => {
  const lacking = row({ key: 'a', lacks: [{ kind: 'item', label: 'Cloth Shirt 0 / 1' }] })
  const coin = row({ key: 'b', lacks: [{ kind: 'coin', label: '5 gold', unknown: true }] })
  const standing = row({ key: 'c', lacks: [{ kind: 'standing', label: 'KoT Amiable (you: ?)', unknown: true }] })
  const free = row({ key: 'd' })
  const done = row({ key: 'e', state: 'done' })
  const all = [lacking, coin, standing, free, done]
  assert.deepEqual(all.map(questOverlayRowReady), [false, true, true, true, true])
  assert.deepEqual(all.map(questOverlayRowUnknown), [false, true, true, false, false])
  assert.equal(questOverlayMissing(lacking), 1)
  assert.equal(questOverlayMissing(coin), 0)
  const on = questOverlayView(all, { sort: 'next', ready: true })
  assert.deepEqual(on.groups.flatMap((g) => g.rows.map((r) => r.key)), ['b', 'c', 'd', 'e'])
  assert.equal(on.hidden, 1)
  assert.equal(questOverlayHiddenText(on.hidden), '1 more not ready')
  const off = questOverlayView(all, { sort: 'next', ready: false })
  assert.equal(off.hidden, 0)
  assert.equal(questOverlayHiddenText(0), '')
  assert.equal(off.shown, 5)
  assert.equal(off.open, 4, 'the header counts open steps, not the struck ones')
  assert.equal(questOverlayTail(off, false), '4 to do')
  assert.equal(questOverlayTail(on, true), '3 of 4')
  assert.equal(questOverlayTail({ open: 0, shown: 1, hidden: 0 }, true), undefined)
  const covered = row({ key: 'f', lacks: [{ kind: 'standing', label: 'x', unknown: true }], marks: { ...NO_MARKS, needs: [{ faction: 'KoT', standing: 'Amiable', state: 'unknown' }] } })
  assert.equal(questOverlayRowUnknown(covered), false, 'the needs diamond already wears the "?"')
})

test('Ready on the real graph: a hand-in whose item is not held hides; holding it shows it', () => {
  const view = (held: Record<string, number>) => questOverlayView(rows({ held }), { sort: 'next', ready: true })
  const verbs = (v: ReturnType<typeof view>) => v.groups.flatMap((g) => g.rows.map((r) => r.verb))
  const without = view({})
  assert.ok(!verbs(without).some((v) => v.startsWith('Give') && v.includes('Altunic')), 'no shirt: the Altunic hand-in is hidden')
  assert.ok(without.hidden > 0)
  const withShirt = view({ 'cloth shirt': 1 })
  assert.ok(verbs(withShirt).some((v) => v.includes('Altunic')), 'shirt held: shown (its standing is unknown, so it keeps a "?")')
})

test('Next is one headerless list; Closest zone groups here first, then by hops, then by name, no zone last', () => {
  const list = [
    row({ key: 'k1', zone: 'Kaladim' }),
    row({ key: 'k2', zone: 'East Commonlands', hops: 2 }),
    row({ key: 'k3' }),
    row({ key: 'k4', zone: 'West Freeport', hops: 0 }),
    row({ key: 'k5', zone: 'Befallen' }),
    row({ key: 'k6', zone: 'West Commonlands', hops: 1 }),
    row({ key: 'k7', zone: 'West Freeport', hops: 0, state: 'done' }),
    row({ key: 'k8', zone: 'West Freeport', hops: 0 })
  ]
  const next = questOverlayView(list, { sort: 'next', ready: false })
  assert.equal(next.groups.length, 1)
  assert.equal(next.groups[0]?.label, '')
  assert.equal(next.groups[0]?.rows.at(-1)?.key, 'k7', 'the struck row sinks')
  const zone = questOverlayView(list, { sort: 'zone', ready: false, here: 'West Freeport' })
  assert.deepEqual(
    zone.groups.map((g) => g.label),
    ['West Freeport · here', 'West Commonlands · 1 zone away', 'East Commonlands · 2 zones away', 'Befallen', 'Kaladim', 'No fixed zone']
  )
  assert.deepEqual(zone.groups[0]?.rows.map((r) => r.key), ['k4', 'k8', 'k7'], 'inside a zone: the plan order, struck last')
})

test('Closest zone with no zone data: here (by name) first, then names', () => {
  const list = [row({ key: 'a', zone: 'Qeynos Hills' }), row({ key: 'b', zone: 'west freeport' }), row({ key: 'c', zone: 'Befallen' })]
  assert.deepEqual(questOverlayView(list, { sort: 'zone', ready: false, here: 'West Freeport' }).groups.map((g) => g.rows[0]?.key), ['b', 'c', 'a'])
})

test('hops come from the map files\' zone graph, both ways; the same zone is 0 even with no graph', () => {
  const exit = (zone: string, name: string) => ({ kind: 'walk' as const, zone, name, label: `to_${name.replace(/ /g, '_')}` })
  // West Freeport states West Commonlands; only East Commonlands states the seam back to West Commonlands.
  const g: ZoneGraph = new Map([
    ['freportw', [exit('commons', 'West Commonlands')]],
    ['ecommons', [exit('commons', 'West Commonlands')]]
  ])
  const list = [row({ key: 'a', zone: 'East Commonlands' }), row({ key: 'b', zone: 'West Freeport' }), row({ key: 'c', zone: 'Kaladim' }), row({ key: 'd' })]
  const out = withQuestOverlayHops(list, 'West Freeport', g)
  assert.deepEqual(out.map((r) => r.hops), [2, 0, undefined, undefined])
  assert.deepEqual(withQuestOverlayHops(list, 'West Freeport', null).map((r) => r.hops), [undefined, 0, undefined, undefined])
  assert.ok(withQuestOverlayHops(out, undefined, g).every((r) => r.hops === undefined), 'no zone known: no distances')
  assert.equal(questOverlayHere('west freeport'), 'West Freeport')
  assert.equal(questOverlayHere(''), undefined)
})

test('what the main window writes reads back the same in the overlay; junk reads as empty', () => {
  const list = rows({ held: { "drom's champagne": 2 } })
  const p = buildQuestOverlayPayload({ loaded: true, character: 'Kamas', zone: 'West Freeport', plan: 2, rows: list })
  assert.deepEqual(parseQuestOverlay(JSON.stringify(p)), JSON.parse(JSON.stringify(p)))
  assert.deepEqual(parseQuestOverlay(null), EMPTY_QUEST_OVERLAY)
  assert.deepEqual(parseQuestOverlay('{not json'), EMPTY_QUEST_OVERLAY)
  assert.deepEqual(parseQuestOverlay('[1,2]'), EMPTY_QUEST_OVERLAY)
  const bad = parseQuestOverlay(JSON.stringify({ loaded: true, plan: 1, rows: [{ key: 'x' }, 7, { key: 'y', verb: 'Kill a rat', state: 'odd', hops: -1 }] }))
  assert.deepEqual(bad.rows.map((r) => [r.key, r.state, r.hops]), [['y', 'todo', undefined]])
  assert.deepEqual(buildQuestOverlayPayload({ loaded: false, plan: 3, rows: list }).rows, [], 'nothing listed before progress is in')
})

test('a tick request goes through only while the row\'s own Done box still says the same', () => {
  const list = rows()
  const target = list.find((r) => r.box !== null)
  assert.ok(target?.box)
  const raw = questOverlayTickRequest(target, 1)
  const req = parseQuestOverlayTick(raw)
  assert.deepEqual(req, { key: target.key, next: true, at: 1 })
  assert.ok(req)
  assert.deepEqual(questOverlayTickWrite(req, list), { keys: target.box.keys, next: true })
  assert.equal(questOverlayTickWrite({ ...req, next: null }, list), null, 'a stale request (the box moved on) writes nothing')
  assert.equal(questOverlayTickWrite({ ...req, key: 'gone' }, list), null)
  assert.equal(questOverlayTickRequest({ key: 'x', box: null }, 1), null)
  assert.equal(questOverlayTickRequest({ key: 'x', box: { ...target.box, disabled: true } }, 1), null)
  assert.equal(parseQuestOverlayTick('{"key":"a","next":"yes","at":1}'), null)
})

test('the empty lines: no character, loading, no plan, all done, nothing ready', () => {
  const base = { loaded: true, plan: 2, rows: 3, shown: 3 }
  assert.match(questOverlayEmptyText({ ...base, noCharacter: true }), /No character/)
  assert.match(questOverlayEmptyText({ ...base, loaded: false }), /Loading/, 'still asking main: loading, never "no character"')
  assert.match(questOverlayEmptyText({ ...base, loaded: false }), /Loading/)
  assert.equal(questOverlayEmptyText({ ...base, plan: 0 }), 'Add quests to your plan in the Quests tab.')
  assert.match(questOverlayEmptyText({ ...base, rows: 0 }), /done/)
  assert.match(questOverlayEmptyText({ ...base, shown: 0 }), /Nothing ready/)
  assert.equal(questOverlayEmptyText(base), '')
})

test('the sort and Ready picks: kept on the quest overlay only, as values it can hold', () => {
  const cfg = (o: unknown): OverlayConfig => ({ open: true, locked: false, bgAlpha: 0.8, questOverlay: o } as OverlayConfig)
  const a = cfg({ sort: 'zone', ready: true })
  applyQuestOverlayKnobs('quests', a)
  assert.deepEqual(a.questOverlay, { sort: 'zone', ready: true })
  const b = cfg({ sort: 'sideways', ready: 'yes' })
  applyQuestOverlayKnobs('quests', b)
  assert.deepEqual(b.questOverlay, {})
  const c = cfg({ sort: 'zone' })
  applyQuestOverlayKnobs('fight', c)
  assert.equal('questOverlay' in c, false, 'another kind never grows it')
  assert.equal(readQuestOverlaySort('zone'), 'zone')
  assert.equal(readQuestOverlaySort(undefined), 'next')
})

test('the Status switch: kept as a boolean, on when never touched', () => {
  const cfg = (o: unknown): OverlayConfig => ({ open: true, locked: false, bgAlpha: 0.8, questOverlay: o } as OverlayConfig)
  const a = cfg({ status: false, focus: true })
  applyQuestOverlayKnobs('quests', a)
  assert.deepEqual(a.questOverlay, { status: false, focus: true })
  const b = cfg({ status: 'off', focus: 1 })
  applyQuestOverlayKnobs('quests', b)
  assert.deepEqual(b.questOverlay, {})
  assert.equal(readQuestOverlayKnobs(undefined).status, true, 'silent and small: on by default')
  assert.equal(readQuestOverlayKnobs({ status: false }).status, false)
  assert.equal(readQuestOverlayKnobs({}).focus, false, 'Focus starts off: show all by default')
})

test('Ready starts on for a player who never touched it; a stored choice stands (owner: "as in available to get, sure")', () => {
  assert.equal(readQuestOverlayKnobs(undefined).ready, true)
  assert.equal(readQuestOverlayKnobs({ sort: 'zone' }).ready, true, 'a sort pick is no Ready pick')
  assert.equal(readQuestOverlayKnobs({ ready: false }).ready, false)
  assert.equal(readQuestOverlayKnobs({ ready: true }).ready, true)
  assert.equal(readQuestOverlayKnobs({ ready: 'no' }).ready, true, 'a value it cannot hold is the default')
})

test('Focus: the current step and the next two; steps that go together count as one and are bracketed', () => {
  const rs = [
    row({ key: 'a', state: 'ready' }),
    row({ key: 'b1', set: 'p:x', state: 'ready' }),
    row({ key: 'c' }),
    row({ key: 'b2', set: 'p:x' }),
    row({ key: 'd' }),
    row({ key: 'e' }),
    row({ key: 'z', state: 'done' })
  ]
  const v = questOverlayView(rs, { sort: 'next', ready: false, focus: true })
  const drawn = v.groups.flatMap((g) => g.rows)
  assert.deepEqual(drawn.map((r) => r.key), ['a', 'b1', 'b2', 'c', 'z'], 'a, the b pair as one step, c; then the row ticked here')
  assert.deepEqual(drawn.map((r) => r.together ?? ''), ['', 'first', 'last', '', ''])
  assert.equal(drawn[1]?.togetherSize, 2)
  assert.equal(v.later, 2, 'd and e')
  assert.equal(questOverlayHiddenText(v.hidden, v.later), '2 more after these')
  const off = questOverlayView(rs, { sort: 'next', ready: false })
  assert.equal(off.groups[0]?.rows.length, rs.length, 'off: everything, as before')
  assert.equal(off.later, 0)
  assert.equal(off.groups[0]?.rows.some((r) => 'together' in r), false, 'no brackets with Focus off')
})

test('Focus after Ready, and in the Closest zone sort', () => {
  const lack = [{ kind: 'item' as const, label: 'Bat Wing 0 / 1' }]
  const rs = [row({ key: 'a', lacks: lack }), row({ key: 'b', zone: 'Qeynos' }), row({ key: 'c', zone: 'Here' }), row({ key: 'd', zone: 'Qeynos' }), row({ key: 'e', zone: 'Far' })]
  const v = questOverlayView(rs, { sort: 'zone', ready: true, focus: true, here: 'Here' })
  assert.deepEqual(v.groups.flatMap((g) => g.rows.map((r) => r.key)), ['c', 'e', 'b'], 'here, then by name (no hops known): Far, Qeynos')
  assert.equal(v.groups[0]?.label, 'Here · here', 'the closest zone first')
  assert.equal(v.groups.flatMap((g) => g.rows).length, 3, 'three steps')
  assert.equal(v.hidden, 1, 'Ready hid a')
  assert.equal(v.later, 1)
  assert.equal(questOverlayHiddenText(v.hidden, v.later), '1 more after these · 1 more not ready')
  assert.equal(questFocusRows([]).length, 0)
})

test('the concurrency key: the page\'s any-order number, else the step the siblings lead to', () => {
  assert.equal(questConcurrentKey({ group: 2, step: { page: 'Q', id: 's' }, parents: ['h'] }), 'g:Q:2')
  assert.equal(questConcurrentKey({ parents: ['h', 'k'] }), 'p:h')
  assert.equal(questConcurrentKey({ parents: [] }), undefined, 'a final step goes with nothing')
  // on the real graph: the prisoner's three hand-ins (Bog Juice, Edible Goo, the cell from Tykar) go together
  const prisoner = rows().filter((r) => r.set !== undefined && r.set.includes('h. k. 102'))
  assert.ok(prisoner.length >= 2, prisoner.map((r) => r.key).join(','))
})

test('a planned quest the wiki marks for deletion is never hidden: its overlay rows wear the mark', () => {
  const d: QuestDetailIndex = { ...details, [ZIMEL]: { ...details[ZIMEL], wikiDeleted: 'No longer in game' } }
  const g = buildQuestGraph(input([zimel], { details: d, npcs, progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] }, evidence: EMPTY_QUEST_EVIDENCE }))
  const gone = questWikiDeletedPages([zimel.page], d)
  assert.deepEqual([...gone], [ZIMEL])
  const marked = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [], gone })
  assert.ok(marked.length > 0 && marked.every((r) => r.gone === true))
  assert.ok(parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows: marked }))).rows.every((r) => r.gone === true))
  assert.ok(questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [] }).every((r) => r.gone === undefined))
})
