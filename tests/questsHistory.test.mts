// questsHistory — the Quests tab's Back / Forward between quests (features/quests/questHistory.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BROWSE, navArrive, navBack, navForward, navGo, sanitizeRoute, type QuestNav } from '../src/renderer/src/features/quests/questHistory'

const here = (scroll: number) => ({ scroll, pageState: { mode: 'list' } })
const quest = (page: string) => ({ kind: 'quest' as const, page })
const START: QuestNav = { route: BROWSE, back: [], fwd: [] }

test('from the list a quest opens with no trail; quest to quest remembers the one left', () => {
  const a = navGo(START, quest('SoulFire'), here(0))
  assert.deepEqual(a.back, [])
  const b = navGo(a, quest('Fiery Avenger'), here(420))
  assert.deepEqual(b.back, [{ route: quest('SoulFire'), scroll: 420, pageState: { mode: 'list' } }])
  // Opening the page already on screen changes nothing.
  assert.equal(navGo(b, quest('Fiery Avenger'), here(9)), b)
})

test('Back restores the page and its scroll; Forward returns; a new page clears Forward', () => {
  const b = navGo(navGo(START, quest('SoulFire'), here(0)), quest('Fiery Avenger'), here(420))
  const back = navBack(b, here(77))
  assert.ok(back)
  assert.deepEqual(back.nav.route, quest('SoulFire'))
  assert.equal(back.restore.scroll, 420)
  assert.deepEqual(back.nav.fwd.map((s) => s.route), [quest('Fiery Avenger')])
  const fwd = navForward(back.nav, here(420))
  assert.ok(fwd)
  assert.deepEqual(fwd.nav.route, quest('Fiery Avenger'))
  assert.equal(fwd.restore.scroll, 77)
  const branched = navGo(back.nav, quest('Torrid Corruptor'), here(5))
  assert.deepEqual(branched.fwd, [])
  assert.equal(navBack(START, here(0)), null)
  assert.equal(navForward(START, here(0)), null)
})

test('the list ends the trail', () => {
  const b = navGo(navGo(START, quest('SoulFire'), here(0)), quest('Fiery Avenger'), here(1))
  assert.deepEqual(navGo(b, BROWSE, here(0)), START)
})

test('a stored route is sanitized', () => {
  assert.deepEqual(sanitizeRoute({ kind: 'quest', page: 'X' }), quest('X'))
  assert.deepEqual(sanitizeRoute({ kind: 'quest' }), BROWSE)
  assert.deepEqual(sanitizeRoute({ kind: 'plan' }), { kind: 'plan' })
  assert.deepEqual(sanitizeRoute('junk'), BROWSE)
})

test('a link from another tab opens its quest on a fresh trail: Back then leaves for that tab, not the page seen before', () => {
  // the session remembers the tab on Fiery Avenger, with SoulFire behind it
  const was = navGo(navGo(START, quest('SoulFire'), here(0)), quest('Fiery Avenger'), here(10))
  const arrived = navArrive(was, quest('Torrid Corruptor'))
  assert.deepEqual(arrived, { route: quest('Torrid Corruptor'), back: [], fwd: [] })
  assert.equal(navBack(arrived, here(0)), null, 'nothing behind: the app Back goes to the origin tab')
  // arriving on the page already on screen drops its trail too; with no trail it changes nothing
  assert.deepEqual(navArrive(was, quest('Fiery Avenger')).back, [])
  assert.equal(navArrive(arrived, quest('Torrid Corruptor')), arrived)
})
