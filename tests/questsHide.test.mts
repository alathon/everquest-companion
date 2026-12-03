// "Hide complete" (owner, 2026-12-02: "a HIDE COMPLETE so ther graph shrinks as they complete? ...
// a few seconds delay before newly chedckmarked complete item hides itself"): which steps hide, the
// sub-tree rule, the waiting list that settles together, and the shrunk graph's layout.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { QUEST_HIDE_DELAY_MS, questHiddenNow, questHideable, questHideGraph, questHidePending, questHideSettleAt } from '../src/shared/quests/questHide'
import { layoutQuestGraph } from '../src/shared/quests/questLayout'
import { questTree } from '../src/shared/quests/questGraphView'
import { EMPTY_QUEST_EVIDENCE } from '../src/shared/quests/types'
import { input, RZ, torrid, zimel, ZIMEL, TORRID } from './questsGraphFixtures.mts'

const tick = (page: string, key: string): Record<string, boolean> => ({ [`${page}|${key}`]: true })
function graph(ticks: Record<string, boolean> = {}, held: Record<string, number> = {}, quests = [zimel]) {
  return buildQuestGraph(input(quests, { progress: { ticks, plan: [], pins: [] }, evidence: { ...EMPTY_QUEST_EVIDENCE, held } }))
}

test('a finished leaf hides; an open step and anything with an open step under it never does', () => {
  const g = graph(tick(ZIMEL, 'i:cloth shirt'), { 'a spider venom sac': 1 })
  const h = questHideable(g)
  assert.ok(h.has('i:cloth shirt'), 'ticked done')
  assert.ok(h.has('i:a spider venom sac'), 'held')
  assert.ok(!h.has(RZ), 'the final step never hides while the quest is open')
  for (const k of h) {
    const n = g.byKey.get(k)!
    assert.ok(['done', 'held', 'met'].includes(n.state), k)
    for (const kid of n.kids) assert.ok(h.has(kid), `${k} hides only with its whole sub-tree (${kid})`)
  }
  for (const n of g.nodes) if (n.state === 'todo' || n.state === 'ready') assert.ok(!h.has(n.key))
})

test('a finished sub-tree goes as a whole; a done quest hides every step', () => {
  const g = graph(tick(ZIMEL, RZ))
  const h = questHideable(g)
  assert.equal(h.size, g.nodes.length, 'the final step done: every step under it is done too')
  assert.equal(questHideGraph(g, h).nodes.length, 0)
})

test('the switch turning on hides at once; a step finished while it is on waits, and a run of ticks settles together', () => {
  const before = new Set(['a'])
  assert.deepEqual(questHidePending(null, before, {}, 100), {}, 'switch on: nothing waits')
  let p = questHidePending(before, new Set(['a', 'b']), {}, 1000)
  assert.deepEqual(p, { b: 1000 })
  assert.deepEqual([...questHiddenNow(new Set(['a', 'b']), p, 1000 + 10)].sort(), ['a'], 'b is still drawn')
  p = questHidePending(new Set(['a', 'b']), new Set(['a', 'b', 'c']), p, 3000)
  assert.equal(questHideSettleAt(p), 3000 + QUEST_HIDE_DELAY_MS, 'the newest tick sets when they all leave')
  assert.deepEqual([...questHiddenNow(new Set(['a', 'b', 'c']), p, 1000 + QUEST_HIDE_DELAY_MS + 1)].sort(), ['a'], 'b waits for c: one re-layout')
  assert.deepEqual([...questHiddenNow(new Set(['a', 'b', 'c']), p, 3000 + QUEST_HIDE_DELAY_MS)].sort(), ['a', 'b', 'c'])
})

test('unticked within the wait it stays; a wait already over does not hold back steps that left', () => {
  let p = questHidePending(new Set(), new Set(['b']), {}, 1000)
  p = questHidePending(new Set(['b']), new Set(), p, 2000)
  assert.deepEqual(p, {}, 'unticked: no longer waiting, and not hideable, so it stays')
  p = questHidePending(new Set(), new Set(['b']), {}, 1000)
  const later = 1000 + QUEST_HIDE_DELAY_MS + 500
  p = questHidePending(new Set(['b']), new Set(['b', 'c']), p, later)
  assert.deepEqual(p, { c: later }, 'b left already; only c waits')
  assert.deepEqual([...questHiddenNow(new Set(['b', 'c']), p, later + 1)], ['b'])
})

test('the shrunk graph: no edge to a hidden step, closed-up columns, kids left of parents, no overlaps', () => {
  const ticks = { ...tick(ZIMEL, 'i:cloth shirt'), ...tick(ZIMEL, "i:drom's champagne"), ...tick(TORRID, 'i:burning soul of the pious') }
  const full = graph(ticks, { 'a spider venom sac': 1, 'glowing sword hilt': 1, 'bog juice': 1 }, [zimel, torrid])
  const hidden = questHideable(full)
  assert.ok(hidden.size > 2)
  const g = questHideGraph(full, hidden)
  assert.equal(g.nodes.length, full.nodes.length - hidden.size)
  const cols = new Set(g.nodes.map((n) => n.col))
  assert.deepEqual([...cols].sort((a, b) => a - b), Array.from({ length: g.maxDepth + 1 }, (_, i) => i), 'no empty column left')
  for (const n of g.nodes) {
    for (const k of n.kids) {
      assert.ok(g.byKey.has(k), `${n.key} keeps no edge to a hidden ${k}`)
      assert.ok(g.byKey.get(k)!.col < n.col)
    }
    for (const p of n.parents) assert.ok(g.byKey.has(p))
  }
  const listed = new Set<string>()
  const walk = (items: ReturnType<typeof questTree>): void => items.forEach((i) => (listed.add(i.key), walk(i.kids)))
  walk(questTree(g))
  assert.deepEqual(listed, new Set(g.nodes.map((n) => n.key)), 'the list shows every kept step and nothing else')
  for (const grouped of [false, true]) {
    const l = layoutQuestGraph(g, { grouped, availWidth: 1000 })
    const boxes = l.nodes
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.key} / ${b.key} overlap`)
    }
    for (const e of l.edges) assert.ok(l.byKey.has(e.from) && l.byKey.has(e.to), 'no dangling edge')
    const wide = layoutQuestGraph(full, { grouped, availWidth: 1000 })
    assert.ok(l.width <= wide.width && l.height <= wide.height, `it shrinks (${String(l.width)}x${String(l.height)} vs ${String(wide.width)}x${String(wide.height)})`)
  }
})
