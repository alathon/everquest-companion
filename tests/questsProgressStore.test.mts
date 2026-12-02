// The Quests tab's stored progress: pure edits (shared/quests/questProgressStore.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_QUEST_LIST,
  MAX_QUEST_TICKS,
  orphanTicks,
  addToPlan,
  rekeyQuestProgress,
  removeFromPlan,
  startQuestOver,
  sanitizeQuestProgress,
  setTick,
  setTicks,
  ticksFull,
  togglePin,
  togglePlan
} from '../src/shared/quests/questProgressStore'
import { createQuestProgressStore, type QuestProgressBridge } from '../src/renderer/src/features/quests/useQuestProgress'
import { EMPTY_QUEST_PROGRESS, type QuestProgressState } from '../src/shared/quests/types'

const empty = (): QuestProgressState => ({ ticks: {}, plan: [], pins: [] })

test('tick, untick by hand, take a detected mark back, clear', () => {
  let s = setTick(empty(), 'a|1', true)
  assert.deepEqual(s.ticks, { 'a|1': true })
  s = setTick(s, 'a|1', false)
  assert.deepEqual(s.ticks, { 'a|1': false })
  s = setTick(s, 'a|1', null)
  assert.deepEqual(s.ticks, {})
})

test('edits return new objects and never touch the input', () => {
  const s = empty()
  const t = setTick(s, 'k', true)
  assert.notEqual(t, s)
  assert.deepEqual(s.ticks, {})
  assert.deepEqual(EMPTY_QUEST_PROGRESS, empty())
})

test('plan add, remove, order kept', () => {
  let s = togglePlan(empty(), 'B')
  s = togglePlan(s, 'A')
  s = togglePlan(s, 'C')
  assert.deepEqual(s.plan, ['B', 'A', 'C'])
  s = removeFromPlan(s, 'A')
  assert.deepEqual(s.plan, ['B', 'C'])
  s = togglePlan(s, 'B')
  assert.deepEqual(s.plan, ['C'])
  assert.deepEqual(removeFromPlan(s, 'nope').plan, ['C'])
})

test('pins toggle and are independent of the plan', () => {
  let s = togglePin(empty(), 'A')
  s = togglePin(s, 'B')
  assert.deepEqual(s.pins, ['A', 'B'])
  assert.deepEqual(s.plan, [])
  assert.deepEqual(togglePin(s, 'A').pins, ['B'])
})

test('sanitize: garbage reads as empty, bad parts are dropped, duplicates folded', () => {
  for (const bad of [null, undefined, 3, 'x', [], true]) assert.deepEqual(sanitizeQuestProgress(bad), empty())
  const s = sanitizeQuestProgress({
    ticks: { ok: true, off: false, bad: 'yes', '': true, n: 1 },
    plan: ['A', 'A', 3, '', ' B '],
    pins: 'nope'
  })
  assert.deepEqual(s, { ticks: { ok: true, off: false }, plan: ['A', 'B'], pins: [] })
})

test('sanitize: caps the lists', () => {
  const plan = Array.from({ length: MAX_QUEST_LIST + 50 }, (_, i) => `q${i}`)
  assert.equal(sanitizeQuestProgress({ plan }).plan.length, MAX_QUEST_LIST)
  const full = { ...empty(), plan: plan.slice(0, MAX_QUEST_LIST) }
  assert.equal(togglePlan(full, 'extra').plan.length, MAX_QUEST_LIST)
})

test('a tick whose step vanished is kept and listed as an orphan', () => {
  let s = setTick(empty(), 'old', true)
  s = setTick(s, 'live', true)
  s = setTick(s, 'taken', false)
  const known = new Set(['live', 'taken'])
  assert.deepEqual(orphanTicks(s, known), ['old'])
  assert.deepEqual(s.ticks, { old: true, live: true, taken: false })
  assert.deepEqual(sanitizeQuestProgress(s).ticks, s.ticks)
})

test('two characters never share state at the pure level', () => {
  const a = setTick(empty(), 'k', true)
  const b = empty()
  assert.deepEqual(b.ticks, {})
  const b2 = togglePlan(b, 'Q')
  assert.deepEqual(a.plan, [])
  assert.deepEqual(a.ticks, { k: true })
  assert.deepEqual(b2.ticks, {})
})

// ---- the renderer's held copy (features/quests/useQuestProgress.ts) ----
function fakeBridge(initial: QuestProgressState) {
  let state = initial
  const rekeys: Record<string, string>[] = []
  let push: (s: QuestProgressState) => void = () => undefined
  let switchTo: () => void = () => undefined
  const b: QuestProgressBridge = {
    getQuestProgress: () => Promise.resolve(state),
    setQuestTick: (k, v) => Promise.resolve((state = setTick(state, k, v))),
    setQuestTicks: (ks, v) => Promise.resolve((state = setTicks(state, ks, v))),
    toggleQuestPlan: (p) => Promise.resolve((state = togglePlan(state, p))),
    addQuestToPlan: (p) => Promise.resolve((state = addToPlan(state, p))),
    startQuestOver: (p) => Promise.resolve((state = startQuestOver(state, p, 1))),
    removeQuestFromPlan: (p) => Promise.resolve((state = removeFromPlan(state, p))),
    toggleQuestPin: (p) => Promise.resolve((state = togglePin(state, p))),
    rekeyQuestProgress: (m) => (rekeys.push({ ...m }), Promise.resolve((state = rekeyQuestProgress(state, m)))),
    onQuestProgress: (cb) => ((push = cb), () => undefined),
    onCharacter: (cb) => ((switchTo = () => cb(null)), () => undefined)
  }
  return { b, rekeys, push: (s: QuestProgressState) => push(s), switchChar: (next: QuestProgressState) => ((state = next), switchTo()) }
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5))

test('held copy: asked once, writes land, a push updates, a switch drops then re-reads the new character', async () => {
  const f = fakeBridge(empty())
  const store = createQuestProgressStore(() => f.b)
  store.subscribe(() => undefined)
  assert.equal(store.current(), null)
  await tick()
  assert.deepEqual(store.current(), empty())
  await store.setTick('k', true)
  assert.deepEqual(store.current()?.ticks, { k: true })
  f.push({ ticks: {}, plan: ['P'], pins: [] })
  assert.deepEqual(store.current()?.plan, ['P'])
  f.switchChar({ ticks: { other: true }, plan: [], pins: [] })
  assert.equal(store.current(), null)
  await tick()
  assert.deepEqual(store.current()?.ticks, { other: true })
})

test('several ticks at once; a full store refuses new keys and says so', () => {
  const s = setTicks(empty(), ['A|i:x', 'B|i:x'], true)
  assert.deepEqual(s.ticks, { 'A|i:x': true, 'B|i:x': true })
  assert.deepEqual(setTicks(s, ['A|i:x', 'B|i:x'], null).ticks, {})
  const many = Object.fromEntries(Array.from({ length: MAX_QUEST_TICKS }, (_, i) => [`k${String(i)}`, true]))
  const full = { ...empty(), ticks: many }
  assert.equal(ticksFull(full), true)
  assert.equal(Object.keys(setTicks(full, ['new'], true).ticks).length, MAX_QUEST_TICKS)
  assert.equal(ticksFull(s), false)
})

test('start over: a since-time for the page, its ticks cleared, others kept; sanitized', () => {
  const s = setTicks(empty(), ['A|i:x', 'A|r:A', 'B|i:x'], true)
  const t = startQuestOver(s, 'A', 1000)
  assert.deepEqual(t.ticks, { 'B|i:x': true })
  assert.deepEqual(t.since, { A: 1000 })
  assert.deepEqual(startQuestOver(t, 'A', 2000).since, { A: 2000 })
  assert.deepEqual(sanitizeQuestProgress({ ...t, since: { A: 1000, B: 'x', C: -1, D: Number.NaN } }).since, { A: 1000 })
  assert.equal('since' in sanitizeQuestProgress({ ticks: {} }), false)
  assert.deepEqual(startQuestOver(t, '', 5), t)
})

test('add to plan is explicit: a page already there stays, never a toggle', () => {
  const s = addToPlan(addToPlan(empty(), 'A'), 'A')
  assert.deepEqual(s.plan, ['A'])
})

test('the carry-over to page ids asks main at most once per character, never in a loop', async () => {
  const f = fakeBridge({ ticks: {}, plan: ['Old Title', 'No Id Page'], pins: [] })
  const store = createQuestProgressStore(() => f.b)
  store.subscribe(() => undefined)
  await tick()
  assert.equal(await store.rekeyOnce({}), false, 'nothing to carry: not asked, guard not spent')
  assert.equal(await store.rekeyOnce({ 'Old Title': '#5' }), true)
  assert.deepEqual(store.current()?.plan, ['#5', 'No Id Page'])
  // what has no id stays a title; asking again is refused until the character changes
  assert.equal(await store.rekeyOnce({ 'Old Title': '#5' }), false)
  assert.equal(f.rekeys.length, 1)
  f.switchChar({ ticks: {}, plan: ['Other'], pins: [] })
  await tick()
  assert.equal(await store.rekeyOnce({ Other: '#6' }), true)
  assert.equal(f.rekeys.length, 2)
})
