// The one-line stat overlay (owner, 2026-11-27): the picker's operations (shared/statLine.ts) and
// what each stat prints (renderer/overlay/statLineCells.ts). The e2e side checks only the wiring.
import test from 'node:test'
import assert from 'node:assert/strict'
import type { SegmentView, SourceView } from '../src/shared/combat'
import type { LootEvent } from '../src/shared/types'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import { EMPTY_ROSTER } from '../src/shared/roster'
import { resolveSlice } from '../src/shared/timeslice'
import {
  STAT_LINE_DEFAULT,
  STAT_LINE_IDS,
  STAT_LINE_LABEL,
  STAT_LINE_SHORT,
  moveStatLine,
  normalizeStatLine,
  statLineIds,
  statLinePickerRows,
  toggleStatLine
} from '../src/shared/statLine'
import {
  STAT_NONE,
  buffValue,
  dpsValue,
  paceValues,
  perHourValue,
  respawnValue,
  statLineCells,
  xpValues,
  zoneValue
} from '../src/renderer/src/overlay/statLineCells'
import { xpOverlayView } from '../src/renderer/src/overlay/xpRows'
import { applyStatLineKnob } from '../src/main/storeSkyQuestsKnob'

const MIN = 60_000
const HOUR = 60 * MIN
const T0 = Date.parse('Sat Aug 01 12:00:00 2026')

// ─── The list and the picker ───────────────────────────────────────────────────────────────

test('every stat has a short label and a picker label', () => {
  for (const id of STAT_LINE_IDS) {
    assert.ok(STAT_LINE_SHORT[id].length > 0 && STAT_LINE_SHORT[id].length <= 6, id)
    assert.ok(STAT_LINE_LABEL[id].length > 0, id)
  }
  assert.ok(STAT_LINE_DEFAULT.every((id) => STAT_LINE_IDS.includes(id)))
})

test('a stored list is cleaned: known ids, each once, in the stored order; a non-list is "never set"', () => {
  assert.deepEqual(normalizeStatLine(['zone', 'bogus', 'dps', 'zone', 7]), ['zone', 'dps'])
  assert.deepEqual(normalizeStatLine([]), [], 'all switched off is a real answer')
  assert.equal(normalizeStatLine(undefined), undefined)
  assert.equal(normalizeStatLine('dps'), undefined)
  assert.deepEqual(statLineIds(undefined), [...STAT_LINE_DEFAULT])
  assert.deepEqual(statLineIds([]), [])
})

test('a tick adds a stat to the end of the line; untick removes it', () => {
  assert.deepEqual(toggleStatLine('coin', ['dps', 'xp']), ['dps', 'xp', 'coin'])
  assert.deepEqual(toggleStatLine('dps', ['dps', 'xp']), ['xp'])
  assert.deepEqual(toggleStatLine('zone', undefined), [...STAT_LINE_DEFAULT, 'zone'], 'starts from the default')
})

test('the arrows move a shown stat one place, and stop at the ends', () => {
  assert.deepEqual(moveStatLine('xp', -1, ['dps', 'xp', 'eta']), ['xp', 'dps', 'eta'])
  assert.deepEqual(moveStatLine('xp', 1, ['dps', 'xp', 'eta']), ['dps', 'eta', 'xp'])
  assert.deepEqual(moveStatLine('dps', -1, ['dps', 'xp']), ['dps', 'xp'])
  assert.deepEqual(moveStatLine('xp', 1, ['dps', 'xp']), ['dps', 'xp'])
  assert.deepEqual(moveStatLine('zone', 1, ['dps', 'xp']), ['dps', 'xp'], 'a hidden stat does not move')
})

test('the picker lists the shown stats in line order, then the rest in catalog order', () => {
  const rows = statLinePickerRows(['zone', 'dps'])
  assert.deepEqual(rows.slice(0, 2), [{ id: 'zone', on: true }, { id: 'dps', on: true }])
  assert.deepEqual(rows.slice(2).map((r) => r.id), STAT_LINE_IDS.filter((id) => id !== 'zone' && id !== 'dps'))
  assert.ok(rows.slice(2).every((r) => !r.on))
})

test('the store keeps the list on the stat line only, cleaned', () => {
  const line = { open: true, locked: false, bgAlpha: 0.7, lineStats: ['coin', 'nope', 'coin'] } as never
  applyStatLineKnob('statLine', line)
  assert.deepEqual((line as { lineStats: string[] }).lineStats, ['coin'])
  const meter = { open: true, locked: false, bgAlpha: 0.7, lineStats: ['coin'] } as never
  applyStatLineKnob('fight', meter)
  assert.equal('lineStats' in meter, false, 'a meter cannot grow a stat list')
})

// ─── The values ────────────────────────────────────────────────────────────────────────────

function source(id: string, kind: SourceView['kind'], total: number): SourceView {
  return { id, name: id, kind, total, dps: 0, pct: 0 } as SourceView
}

test('DPS is the meters\' You scope: you and your pets, over your own attacking time', () => {
  const seg = {
    entities: [source('you', 'you', 6000), source('pet:1', 'pet', 2000), source('member:bob', 'member', 4000)],
    outTotal: 12_000,
    outDps: 120,
    selfSec: 80
  } as unknown as SegmentView
  assert.deepEqual(dpsValue(seg, EMPTY_ROSTER), { value: '100', unit: '', detail: '' })
  const noOwnClock = { ...seg, selfSec: undefined } as SegmentView
  assert.equal(dpsValue(noOwnClock, EMPTY_ROSTER).value, '80', 'the fight rate, your share of it')
  assert.deepEqual(dpsValue(null, EMPTY_ROSTER), STAT_NONE)
  const othersOnly = { ...seg, entities: [source('member:bob', 'member', 4000)] } as unknown as SegmentView
  assert.deepEqual(dpsValue(othersOnly, EMPTY_ROSTER), STAT_NONE, 'nothing of yours landed: no number')
})

/** An hour of farming ending at T0 at 2% a kill, a ding to 20 before it, coin and motes. */
function farming(): ProgressionSnap {
  const s = {
    expTs: [], expPct: [], expFlag: [],
    killTs: [], killZone: [], killCredit: [],
    witnessTs: [], recentKills: [], lootTs: [],
    zoneStart: [T0 - HOUR], zoneEnd: [0], zoneName: ['Befallen'],
    offlineStart: [], offlineEnd: [], offlineCamped: [],
    levelTs: [T0 - HOUR + 30_000], levelValue: [20], aaGainTs: [], aaGainAmount: [],
    coinTs: [T0 - 30 * MIN], coinCopper: [5000], coinSold: [''],
    lastTs: T0, windowStart: 0, dropped: 0
  } as unknown as ProgressionSnap
  for (let ts = T0 - HOUR + MIN; ts < T0; ts += MIN) {
    s.expTs.push(ts)
    s.expPct.push(1)
    s.expFlag.push(0)
    s.killTs.push(ts)
    s.killZone.push(0)
    s.killCredit.push(0)
  }
  return s
}

const LOOT: LootEvent[] = [
  { ts: T0 - 40 * MIN, item: 'Mote of Minor Potential', zone: 'Befallen' },
  { ts: T0 - 20 * MIN, item: 'Mote of Major Potential', zone: 'Befallen', count: 2 },
  { ts: T0 - 10 * MIN, item: 'Bone Chips', zone: 'Befallen' }
]

test('XP, AA, time to level and coin are the XP overlay\'s own rows', () => {
  const snap = farming()
  const slice = resolveSlice({ snap, bounds: { lo: T0 - HOUR, hi: T0 }, id: 'zoneSession' })
  const view = xpOverlayView({ snap, loot: LOOT, slice, visible: ['xp', 'eta', 'coin'] })
  const v = xpValues(view)
  const row = (id: string) => view.rows.find((r) => r.id === id)
  assert.equal(v.xp.value, row('xp')?.value)
  assert.equal(v.xp.unit, 'lvl/hr')
  assert.equal(v.aa.value, row('aa')?.value)
  assert.equal(v.eta.value, row('eta')?.value)
  assert.equal(v.eta.detail, '', 'the line keeps to the number; the XP window has the detail')
  assert.equal(v.coin.value, row('coin')?.value)
  assert.equal(v.coin.unit, 'pp/hr')
  const none = xpValues({ ...view, rows: [] })
  assert.deepEqual(none.xp, STAT_NONE, 'a row the XP view did not draw is the dash, not a 0')
})

test('motes are every tier per hour, over the same slice and hour', () => {
  const snap = farming()
  const slice = resolveSlice({ snap, bounds: { lo: T0 - HOUR, hi: T0 }, id: 'zoneSession' })
  const v = paceValues({ snap, loot: LOOT, slice, basis: 'elapsed' })
  assert.deepEqual(v.motes, { value: '3.00', unit: '/hr', detail: '' })
  const empty = resolveSlice({ snap: { ...snap, lastTs: 0 }, bounds: null, id: 'all' })
  assert.deepEqual(paceValues({ snap, loot: LOOT, slice: empty, basis: 'elapsed' }).motes, STAT_NONE)
})

test('fragments are every Fragment of Potential tier per hour, never added to the motes', () => {
  const snap = farming()
  const slice = resolveSlice({ snap, bounds: { lo: T0 - HOUR, hi: T0 }, id: 'zoneSession' })
  const loot: LootEvent[] = [
    ...LOOT,
    { ts: T0 - 30 * MIN, item: 'Fragment of Grand Potential', zone: 'Befallen' },
    { ts: T0 - 15 * MIN, item: 'Fragment of Minor Potential', zone: 'Befallen', count: 3 }
  ]
  const v = paceValues({ snap, loot, slice, basis: 'elapsed' })
  assert.deepEqual(v.frags, { value: '4.00', unit: '/hr', detail: '' })
  assert.equal(v.motes.value, '3.00', 'the motes count is unchanged by the fragments')
  assert.equal(paceValues({ snap, loot: LOOT, slice, basis: 'elapsed' }).frags.value, '0.00', 'none looted is a measured 0')
  const empty = resolveSlice({ snap: { ...snap, lastTs: 0 }, bounds: null, id: 'all' })
  assert.deepEqual(paceValues({ snap, loot, slice: empty, basis: 'elapsed' }).frags, STAT_NONE)
})

test('kills per hour are the credited kills of the same slice, the Leveling tab\'s kills/hr', () => {
  const snap = farming()
  const slice = resolveSlice({ snap, bounds: { lo: T0 - HOUR, hi: T0 }, id: 'zoneSession' })
  // 59 kills, one a minute, over the hour in Befallen.
  assert.deepEqual(paceValues({ snap, loot: LOOT, slice, basis: 'elapsed' }).kills, { value: '59.0', unit: '/hr', detail: '' })
  const empty = resolveSlice({ snap: { ...snap, lastTs: 0 }, bounds: null, id: 'all' })
  assert.deepEqual(paceValues({ snap, loot: LOOT, slice: empty, basis: 'elapsed' }).kills, STAT_NONE)
})

test('a count per hour needs a measurable span', () => {
  assert.deepEqual(perHourValue(6, { basis: 'elapsed', word: 'elapsed', ms: 2 * HOUR, measurable: true }), { value: '3.00', unit: '/hr', detail: '' })
  assert.deepEqual(perHourValue(6, { basis: 'elapsed', word: 'elapsed', ms: 0, measurable: false }), STAT_NONE)
})

test('zone, buff and respawn read the first row their home surface already orders', () => {
  assert.deepEqual(zoneValue('Befallen'), { value: 'Befallen', unit: '', detail: '' })
  assert.deepEqual(zoneValue(undefined), STAT_NONE)
  assert.deepEqual(buffValue({ id: 'a', name: 'Clarity', remainingMs: 125_000, overdue: false }), {
    value: '2m 05s',
    unit: '',
    detail: 'Clarity'
  })
  assert.equal(buffValue({ id: 'a', name: 'Clarity', remainingMs: 0, overdue: true }).value, 'ending')
  assert.deepEqual(buffValue(undefined), STAT_NONE)
  assert.deepEqual(respawnValue({ id: 'r', display: 'a gnoll pup', label: 'UP', seen: true, due: true }), {
    value: 'UP',
    unit: '',
    detail: 'a gnoll pup'
  })
  assert.deepEqual(respawnValue(undefined), STAT_NONE)
})

test('the cells follow the player\'s order, and a stat with no reading shows the dash', () => {
  const cells = statLineCells(['zone', 'dps'], { zone: zoneValue('Befallen') })
  assert.deepEqual(cells.map((c) => [c.id, c.label, c.value]), [
    ['zone', 'Zone', 'Befallen'],
    ['dps', 'DPS', STAT_NONE.value]
  ])
  assert.deepEqual(statLineCells([], {}), [])
})
