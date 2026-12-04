// The quest item warning without the per-push rebuild (efficiency review 2026-12-03, #4 and #5): new
// rows read from where the last look stopped (`freshTail`), the one-pass `freshRows` against the sort
// it replaced, the items a plan can ever need (`questPlanItemKeys`), and when a built graph may stand
// for new evidence (shared/quests/questGraphReuse.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { graphEvidenceRead, graphItemKeys, sameGraphEvidence } from '../src/shared/quests/questGraphReuse'
import { freshRows, freshTail, NO_MARK, NO_TAIL, QUEST_ITEM_LIVE_MS, questPlanItemKeys, questPlanItemNeeds, type SeenMark, type TailMark } from '../src/shared/quests/questLootWarn'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestEvidence } from '../src/shared/quests/types'
import { input, torrid, zimel } from './questsGraphFixtures.mts'

const key = (s: string): string => s.toLowerCase()

interface Row {
  ts: number
  id: number
}

/** The sort-based `freshRows` this one replaced, kept as the reference the new reads must equal. */
function sortedReference(rows: readonly Row[], mark: SeenMark, now: number): { fresh: Row[]; mark: SeenMark } {
  const sorted = [...rows].sort((a, b) => a.ts - b.ts)
  let skip = mark.atTs
  const fresh: Row[] = []
  for (const r of sorted) {
    if (r.ts < mark.ts) continue
    if (r.ts === mark.ts && skip > 0) {
      skip--
      continue
    }
    if (now - r.ts <= QUEST_ITEM_LIVE_MS) fresh.push(r)
  }
  const top = sorted.at(-1)?.ts
  if (top === undefined || top < mark.ts) return { fresh, mark }
  return { fresh, mark: { ts: top, atTs: sorted.filter((r) => r.ts === top).length } }
}

/** A small seeded generator, so a failure replays. */
function rng(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

test('one pass: the same fresh rows, order and mark as the sort it replaced, on unsorted lists with ties', () => {
  const r = rng(7)
  for (let round = 0; round < 300; round++) {
    const now = 1_000_000
    const rows: Row[] = Array.from({ length: Math.floor(r() * 30) }, (_, id) => ({ ts: now - Math.floor(r() * 8) * 30_000, id }))
    const at = rows.length ? rows[Math.floor(r() * rows.length)].ts : 0
    const marks: SeenMark[] = [NO_MARK, { ts: at, atTs: Math.floor(r() * 3) }, { ts: now + 1, atTs: 0 }]
    for (const mark of marks) assert.deepEqual(freshRows(rows, mark, now), sortedReference(rows, mark, now), `round ${String(round)}`)
  }
})

test('the tail: a list that only grew gives exactly what a read of the whole list gives', () => {
  const r = rng(11)
  for (let round = 0; round < 200; round++) {
    let now = 5_000_000
    let rows: Row[] = []
    let tail: TailMark = NO_TAIL
    let whole: SeenMark = NO_MARK
    let id = 0
    for (let push = 0; push < 25; push++) {
      // appended like the loot module's frames: the old rows kept, new ones concatenated, at the
      // newest second, a little later, or (a log out of order) a little earlier
      const add = Array.from({ length: Math.floor(r() * 4) }, () => ({ ts: now - Math.floor(r() * 3) * 1000 + (r() < 0.3 ? 0 : 1000), id: id++ }))
      rows = rows.concat(add)
      now += Math.floor(r() * 3) * 1000
      const a = freshTail(rows, tail, now)
      const b = sortedReference(rows, whole, now)
      assert.deepEqual(a.fresh, b.fresh, `round ${String(round)} push ${String(push)}`)
      assert.deepEqual({ ts: a.mark.ts, atTs: a.mark.atTs }, b.mark)
      tail = a.mark
      whole = b.mark
    }
  }
})

test('the tail reads only the new rows, and a replaced list (a character switch) is read whole', () => {
  const now = 10_000_000
  const old = Array.from({ length: 11_000 }, (_, i) => ({ ts: now - (11_000 - i) * 60_000, id: i }))
  const first = freshTail(old, NO_TAIL, now)
  assert.equal(first.mark.len, 11_000)
  const added = { ts: now, id: -1 }
  const grown = old.concat([added])
  // a row the tail would skip is never looked at: poison the old ones and the read still answers
  const poisoned = new Proxy(grown, {
    get(target, prop, recv) {
      if (typeof prop === 'string' && /^\d+$/.test(prop) && Number(prop) < 10_999) throw new Error('read an old row: ' + prop)
      return Reflect.get(target, prop, recv)
    }
  })
  assert.deepEqual(freshTail(poisoned, first.mark, now).fresh, [added])
  // another world's list of the same length: no shared last row, so the whole list is read
  const other = old.map((r) => ({ ...r }))
  const swapped = freshTail(other, first.mark, now)
  assert.deepEqual(swapped.fresh, sortedReference(other, first.mark, now).fresh)
  assert.equal(swapped.mark.len, 11_000)
  // a list whose newest row is older than the mark keeps the mark, and is read whole next time
  const older = [{ ts: now - 5 * 60_000, id: 1 }]
  const back = freshTail(older, first.mark, now)
  assert.equal(back.mark.ts, first.mark.ts)
  assert.equal(back.mark.len, 0)
})

function planGraph(evidence: QuestEvidence) {
  return buildQuestGraph(
    input([zimel, torrid], {
      inPlan: new Set([zimel.page, torrid.page]),
      progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page, torrid.page] },
      evidence
    })
  )
}

test('the items a plan can ever need hold every key its needs answer for, done steps or not', () => {
  const plan = [zimel.page, torrid.page]
  const keys = questPlanItemKeys(planGraph(EMPTY_QUEST_EVIDENCE), plan, {}, key)
  for (const held of [{}, { "drom's champagne": 4 }, { "drom's champagne": 9, soulfire: 1 }]) {
    const needs = questPlanItemNeeds(planGraph({ ...EMPTY_QUEST_EVIDENCE, held }), plan, {}, key)
    for (const k of needs.keys()) assert.ok(keys.has(k), k)
  }
  assert.ok(keys.has("drom's champagne"))
  assert.equal(keys.has('bat wing'), false, 'an item no step takes')
})

test('a built graph stands for new evidence that agrees on what it read, and only then', () => {
  const ev: QuestEvidence = { ...EMPTY_QUEST_EVIDENCE, held: { "drom's champagne": 1 } }
  const g = planGraph(ev)
  const read = graphEvidenceRead(g, ev, key)
  assert.ok(graphItemKeys(g, key).includes("drom's champagne"))
  const unrelated: QuestEvidence = { ...ev, held: { ...ev.held, 'bat wing': 3 }, looted: { 'bat wing': { ts: 5 } } }
  assert.equal(sameGraphEvidence(read, unrelated), true, 'a loot no node takes moves nothing')
  assert.deepEqual(planGraph(unrelated).nodes.map((n) => [n.key, n.state, n.have]), g.nodes.map((n) => [n.key, n.state, n.have]))
  assert.equal(sameGraphEvidence(read, { ...ev, held: { "drom's champagne": 2 } }), false, 'a node item\'s count moved')
  assert.equal(sameGraphEvidence(read, { ...ev, looted: { "drom's champagne": { ts: 9 } } }), false, 'its newest loot moved')
  assert.equal(sameGraphEvidence(read, { ...ev, heldFrom: { "drom's champagne": 'inventory' } }), false, 'its witness moved')
  assert.equal(sameGraphEvidence(read, { ...ev, handIns: [] }), false, 'new hand-ins (by identity)')
  assert.equal(sameGraphEvidence(read, { ...ev, standings: {} }), false, 'new standings (by identity)')
})
