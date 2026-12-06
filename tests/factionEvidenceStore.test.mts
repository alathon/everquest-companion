// The window's one faction evidence report (renderer/src/features/factions/factionEvidenceStore.ts,
// efficiency review 2026-12-03 #6): readers share one ask, a new dump asks again, an overtaken reply is
// dropped for the newest question, the live nudges are attached once, and a same answer keeps its
// identity.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FactionEvidenceReport } from '../src/shared/factionLog'
import { createFactionEvidenceStore, movesEvidence } from '../src/renderer/src/features/factions/factionEvidenceStore'

function report(rows: number): FactionEvidenceReport {
  return { rows: Array.from({ length: rows }, (_, i) => ({ name: `F${String(i)}` })), complete: true } as unknown as FactionEvidenceReport
}

function harness() {
  const asks: { minutes: number; resolve: (r: FactionEvidenceReport | null) => void; reject: () => void }[] = []
  let watching = 0
  let nudge: (() => void) | null = null
  let clock = 1000
  const store = createFactionEvidenceStore(
    () => ({
      factionsEvidence: (minutes) =>
        new Promise((resolve, reject) => {
          asks.push({ minutes, resolve, reject: () => reject(new Error('no')) })
        }),
      watch: (n) => {
        watching++
        nudge = n
        return () => {
          watching--
          nudge = null
        }
      }
    }),
    { now: () => clock, refresh: (run) => ({ nudge: run, cancel: () => undefined }), freshMs: 3000 }
  )
  const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
  return { store, asks, flush, watching: () => watching, nudge: () => nudge?.(), tick: (ms: number) => (clock += ms) }
}

test('readers mounting together share one ask, and all see its answer', async () => {
  const h = harness()
  let seen = 0
  const offs = [1, 2, 3].map(() => h.store.subscribe(30, () => seen++))
  for (let i = 0; i < 3; i++) h.store.wanted(30, 'dump-1')
  assert.equal(h.asks.length, 1)
  assert.equal(h.watching(), 1, 'the live nudges are attached once')
  h.asks[0].resolve(report(2))
  await h.flush()
  assert.equal(seen, 3)
  assert.equal(h.store.current(30)?.rows.length, 2)
  // a reader mounting just after takes the fresh answer; a later one asks again
  h.store.wanted(30, 'dump-1')
  assert.equal(h.asks.length, 1)
  h.tick(5000)
  h.store.wanted(30, 'dump-1')
  assert.equal(h.asks.length, 2)
  for (const off of offs) off()
  assert.equal(h.watching(), 0, 'detached with the last reader')
})

test('a new dump asks again, once for all the readers that report it', async () => {
  const h = harness()
  const off = h.store.subscribe(30, () => undefined)
  h.store.wanted(30, 'dump-1')
  h.asks[0].resolve(report(1))
  await h.flush()
  h.store.wanted(30, 'dump-2')
  h.store.wanted(30, 'dump-2')
  assert.equal(h.asks.length, 2)
  off()
})

test('an ask overtaken while out is dropped, and the newest question is asked', async () => {
  const h = harness()
  const off = h.store.subscribe(30, () => undefined)
  h.store.wanted(30, 'dump-1')
  h.store.wanted(30, 'dump-2')
  assert.equal(h.asks.length, 1, 'one ask out at a time')
  h.asks[0].resolve(report(1))
  await h.flush()
  assert.equal(h.store.current(30), null, 'the old dump\'s answer is not shown')
  assert.equal(h.asks.length, 2)
  h.asks[1].resolve(report(4))
  await h.flush()
  assert.equal(h.store.current(30)?.rows.length, 4)
  off()
})

test('the live nudges ask through the store; a same answer keeps its identity; a failure shows the dump alone', async () => {
  const h = harness()
  let changes = 0
  const off = h.store.subscribe(30, () => changes++)
  h.store.wanted(30, 'dump-1')
  h.asks[0].resolve(report(2))
  await h.flush()
  const first = h.store.current(30)
  h.nudge()
  h.nudge()
  assert.equal(h.asks.length, 2, 'a nudge while one is out joins it')
  h.asks[1].resolve(report(2))
  await h.flush()
  assert.equal(h.asks.length, 3, 'the joined nudge asks after')
  h.asks[2].resolve(report(2))
  await h.flush()
  assert.equal(h.store.current(30), first)
  assert.equal(changes, 1)
  h.nudge()
  h.asks[3].reject()
  await h.flush()
  assert.equal(h.store.current(30), null)
  off()
})

test('each recent window keeps its own report', async () => {
  const h = harness()
  const a = h.store.subscribe(30, () => undefined)
  const b = h.store.subscribe(120, () => undefined)
  h.store.wanted(30, 'd')
  h.store.wanted(120, 'd')
  assert.deepEqual(h.asks.map((x) => x.minutes), [30, 120])
  h.asks[1].resolve(report(5))
  await h.flush()
  assert.equal(h.store.current(30), null)
  assert.equal(h.store.current(120)?.rows.length, 5)
  a()
  b()
})

test('the live nudge is the faction log cursor or a world change, not every module that moves', () => {
  assert.equal(movesEvidence({ moduleId: 'factionLog', seq: 9 }), true)
  assert.equal(movesEvidence({ moduleId: '*', seq: -1 }), true)
  assert.equal(movesEvidence({ moduleId: 'loot', seq: 9 }), false)
  assert.equal(movesEvidence({ moduleId: 'combat', seq: 9 }), false)
})
