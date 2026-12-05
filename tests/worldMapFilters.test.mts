// The World map's filters (shared/worldMap/filters.ts; owner 2026-12-04: "we need more filter options to
// display stuff on the overlay map"): search, ready only, step kind, plan quests, zone level range.

import test from 'node:test'
import assert from 'node:assert/strict'
import { NO_WORLD_FILTER, aroundLevel, filterWorld, levelEnd, readWorldFilter, worldBandsByStem, worldFilterCount, worldFilterOn, worldKindsPresent, type FilterCtx, type WorldFilter } from '../src/shared/worldMap/filters'
import type { WorldStep } from '../src/shared/worldMap/steps'
import { readWorldViewPrefs } from '../src/shared/worldMap/viewPrefs'

const step = (key: string, o: Partial<WorldStep>): WorldStep => ({ key, verb: key, kind: 'other', zone: null, quests: ['QA'], ready: false, lacks: [], blockers: [], hard: false, ...o })

const STEPS: WorldStep[] = [
  step('buy', { verb: 'Buy Drom`s Champagne', kind: 'item', zone: 'highpass', ready: true, quests: ['QA'] }),
  step('kill', { verb: 'Kill a gnoll pup', kind: 'kill', zone: 'qeytoqrg', ready: true, quests: ['QB'], lacks: [] }),
  step('give', { verb: 'Give the Note to Tykar', kind: 'hand', zone: 'qeynos', npc: 'Tykar Renlin', quests: ['QA', 'QB'], lacks: ['Gnoll Fang 0 / 2'] }),
  step('lava', { verb: 'Loot a Fire Opal', kind: 'item', zone: 'lavastorm', quests: ['QB'] }),
  step('anywhere', { verb: 'Combine the parts', kind: 'combine', zone: null, ready: true, quests: ['QA'] })
]

const ZONES = [
  { id: 'highpass', name: 'Highpass Hold' },
  { id: 'qeytoqrg', name: 'Qeynos Hills' },
  { id: 'qeynos', name: 'South Qeynos' },
  { id: 'lavastorm', name: 'Lavastorm Mountains' },
  { id: 'befallen', name: 'Befallen' }
]

const band = (lo: number, hi: number) => ({ n: 30, typical: [lo, hi] as const, min: lo, max: hi })

const CTX: FilterCtx = {
  plan: ['QA', 'QB'],
  questName: (p) => (p === 'QA' ? 'The Fiery Avenger' : 'Orc Bounty'),
  zones: ZONES,
  bands: new Map([
    ['highpass', band(15, 25)],
    ['qeytoqrg', band(1, 8)],
    ['lavastorm', band(25, 40)]
  ])
}

const run = (f: Partial<WorldFilter>, ctx: FilterCtx = CTX) => filterWorld(STEPS, { ...NO_WORLD_FILTER, ...f }, ctx)
const keys = (f: Partial<WorldFilter>, ctx?: FilterCtx) => run(f, ctx).steps.map((s) => s.key)

test('no filter keeps every step and dims nothing', () => {
  const r = run({})
  assert.equal(r.on, false)
  assert.equal(r.steps.length, STEPS.length)
  assert.equal(r.dim.size, 0)
})

test('search: every word in the step`s line, NPC, zone, quest or lacks; case-blind', () => {
  assert.deepEqual(keys({ q: 'tykar' }), ['give'])
  assert.deepEqual(keys({ q: 'gnoll' }), ['kill', 'give'], 'the kill line and the hand-in that lacks Gnoll Fangs')
  assert.deepEqual(keys({ q: 'GNOLL fang' }), ['give'], 'every word must match')
  assert.deepEqual(keys({ q: 'fiery avenger' }), ['buy', 'give', 'anywhere'], 'a quest name keeps its steps')
  assert.deepEqual(keys({ q: 'highpass' }), ['buy'], 'a zone name keeps the steps there')
})

test('search dims the zones it does not find; a zone found by name stays even with no step', () => {
  const r = run({ q: 'befallen' })
  assert.equal(r.steps.length, 0)
  assert.ok(!r.dim.has('befallen'))
  assert.ok(r.dim.has('highpass') && r.dim.has('qeynos'))
  const g = run({ q: 'gnoll' })
  assert.deepEqual([...g.dim].sort(), ['befallen', 'highpass', 'lavastorm'])
})

test('with the Wish list on, a wished item`s name finds the zones it drops in', () => {
  const wish = new Map([['befallen', [{ item: 'Ghoulbane', itemKey: 'ghoulbane', mob: 'a ghoul' }]]])
  const r = run({ q: 'ghoulbane' }, { ...CTX, wish })
  assert.ok(!r.dim.has('befallen'))
  assert.ok(r.dim.has('highpass'))
})

test('ready only, step kinds and plan quests narrow the steps', () => {
  assert.deepEqual(keys({ ready: true }), ['buy', 'kill', 'anywhere'])
  assert.deepEqual(keys({ kinds: ['item'] }), ['buy', 'lava'])
  assert.deepEqual(keys({ kinds: ['kill', 'hand'] }), ['kill', 'give'])
  assert.deepEqual(keys({ quests: ['QB'] }), ['kill', 'give', 'lava'])
  assert.deepEqual(keys({ quests: ['QB'], ready: true }), ['kill'])
  assert.equal(keys({ quests: ['Gone From Plan'] }).length, STEPS.length, 'a quest no longer in the plan narrows nothing')
  assert.equal(run({ kinds: ['kill'] }).dim.size, 0, 'step filters dim no zone')
})

test('level range: zones whose typical band meets it; unknown zones and zoneless steps stay', () => {
  const r = run({ lo: 20, hi: 30 })
  assert.deepEqual(
    r.steps.map((s) => s.key),
    ['buy', 'give', 'lava', 'anywhere']
  )
  assert.ok(r.dim.has('qeytoqrg'), 'Qeynos Hills (1-8) is set aside')
  assert.ok(!r.dim.has('qeynos'), 'a city with no band stays')
  assert.deepEqual(keys({ lo: 30, hi: null }), ['give', 'lava', 'anywhere'], 'an open top end')
  assert.deepEqual(keys({ lo: 30, hi: 20 }), keys({ lo: 20, hi: 30 }), 'ends out of order read in order')
})

test('the badge counts the popover`s filters; the search shows itself', () => {
  assert.equal(worldFilterCount(NO_WORLD_FILTER, ['QA']), 0)
  assert.equal(worldFilterCount({ ...NO_WORLD_FILTER, q: 'x', ready: true, kinds: ['kill'], quests: ['QA'], lo: 5, hi: null }, ['QA']), 4)
  assert.equal(worldFilterCount({ ...NO_WORLD_FILTER, quests: ['Gone'] }, ['QA']), 0)
  assert.equal(worldFilterOn({ ...NO_WORLD_FILTER, q: '  ' }, []), false)
  assert.equal(worldFilterOn({ ...NO_WORLD_FILTER, q: 'x' }, []), true)
})

test('kinds present, in the filter`s order; level helpers clamp', () => {
  assert.deepEqual(worldKindsPresent(STEPS), ['hand', 'kill', 'item', 'combine'])
  assert.deepEqual(aroundLevel(3), { lo: 1, hi: 8 })
  assert.deepEqual(aroundLevel(68), { lo: 63, hi: 70 })
  assert.equal(levelEnd(''), null)
  assert.equal(levelEnd('0'), 1)
  assert.equal(levelEnd('99'), 70)
  assert.equal(levelEnd('abc'), null)
})

test('bands fold to map stems and skip zones with too little data', () => {
  const by = worldBandsByStem(new Map([['Befallen', band(5, 15)], ['Lavastorm Mountains', { n: 2, typical: [30, 40] as const, min: 30, max: 40 }]]))
  assert.deepEqual([...by.keys()], ['befallen'])
})

test('read back: junk is off; unknown kinds drop; levels clamp; remembered with the map`s other choices', () => {
  assert.deepEqual(readWorldFilter(null), NO_WORLD_FILTER)
  assert.deepEqual(readWorldFilter('x'), NO_WORLD_FILTER)
  const f = readWorldFilter({ q: 'gnoll', kinds: ['kill', 'fly', 'kill'], ready: 'yes', quests: ['QA', 3], lo: -4, hi: 120.6 })
  assert.deepEqual(f, { q: 'gnoll', kinds: ['kill'], ready: false, quests: ['QA'], lo: 1, hi: 70 })
  assert.deepEqual(readWorldViewPrefs(null).filter, NO_WORLD_FILTER)
  assert.deepEqual(readWorldViewPrefs(JSON.stringify({ style: 'ink', filter: { ready: true } })).filter, { ...NO_WORLD_FILTER, ready: true })
})
