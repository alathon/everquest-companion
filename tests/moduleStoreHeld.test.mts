// moduleStore's held reader (efficiency review 2026-12-03, "Wiki Gaps overlay feed"): a reader
// that asked for a hold re-reads a moved module once per hold, unless a reader beside it takes
// every push. The bridge, the frame and the clock are all the test's, as in moduleStore.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createModuleStore, type ModuleBridge } from '../src/renderer/src/lib/moduleStore'
import type { ModuleChanged, ModuleSnapshot } from '../src/shared/types'

type Resolve = (v: ModuleSnapshot<unknown> | null) => void

/** The bridge: fetches recorded and answered by the test, cursors pushed by it. */
function spyBridge(): {
  bridge: ModuleBridge
  fetchesOf: (id: string) => number
  reply: (id: string, state: unknown, seq: number) => Promise<void>
  push: (id: string, seq: number) => void
  schedule: (run: () => void) => void
  runFrame: () => void
} {
  const fetches: string[] = []
  const waiting = new Map<string, Resolve[]>()
  let cursorCbs: ((c: ModuleChanged) => void)[] = []
  let armed: (() => void)[] = []
  const bridge = {
    getModuleSnapshot: (id: string) => {
      fetches.push(id)
      return new Promise<ModuleSnapshot<unknown> | null>((resolve) => {
        waiting.set(id, [...(waiting.get(id) ?? []), resolve])
      })
    },
    onModuleChanged: (cb: (c: ModuleChanged) => void) => {
      cursorCbs = [...cursorCbs, cb]
      return (): void => {
        cursorCbs = cursorCbs.filter((x) => x !== cb)
      }
    },
    onCharacter: () => () => undefined
  } as unknown as ModuleBridge
  return {
    bridge,
    fetchesOf: (id) => fetches.filter((f) => f === id).length,
    reply: async (id, state, seq) => {
      const next = waiting.get(id)?.shift()
      assert.ok(next, `nothing was waiting on a ${id} snapshot`)
      next({ seq, state })
      await Promise.resolve()
      await Promise.resolve()
    },
    push: (id, seq) => {
      for (const cb of cursorCbs) cb({ moduleId: id, seq })
    },
    schedule: (run) => {
      armed = [...armed, run]
    },
    runFrame: () => {
      const due = armed
      armed = []
      for (const run of due) run()
    }
  }
}


/** A clock the test moves, and the one-shot timers armed on it. */
function heldClock(): { clock: { now: () => number; after: (ms: number, run: () => void) => () => void }; advance: (ms: number) => void; armed: () => number } {
  let t = 1_000
  let timers: { at: number; run: () => void }[] = []
  return {
    clock: {
      now: () => t,
      after: (ms, run) => {
        const timer = { at: t + ms, run }
        timers = [...timers, timer]
        return () => {
          timers = timers.filter((x) => x !== timer)
        }
      }
    },
    advance: (ms) => {
      t += ms
      const due = timers.filter((x) => x.at <= t)
      timers = timers.filter((x) => x.at > t)
      for (const x of due) x.run()
    },
    armed: () => timers.length
  }
}

test('A HELD READER RE-READS A MOVED MODULE ONCE PER HOLD, NOT ON EVERY CURSOR', async () => {
  const spy = spyBridge()
  const time = heldClock()
  const store = createModuleStore({ bridge: spy.bridge, schedule: spy.schedule, clock: time.clock })
  let told = 0
  store.subscribe('gaps', () => (told += 1), 15_000)
  assert.equal(spy.fetchesOf('gaps'), 1, 'the first read is not held')
  await spy.reply('gaps', { rows: 1 }, 1)
  // Three cursors inside the hold: nothing is read, one re-read is armed.
  for (const seq of [2, 3, 4]) spy.push('gaps', seq)
  spy.runFrame()
  assert.equal(spy.fetchesOf('gaps'), 1, 'a held reader re-read on a cursor')
  assert.equal(time.armed(), 1, 'one held re-read, not one per cursor')
  time.advance(14_999)
  spy.runFrame()
  assert.equal(spy.fetchesOf('gaps'), 1)
  time.advance(1)
  spy.runFrame()
  assert.equal(spy.fetchesOf('gaps'), 2, 'the hold passed and the module was read once')
  await spy.reply('gaps', { rows: 4 }, 4)
  assert.equal(told, 2)
})

test('A READER THAT TAKES EVERY PUSH IS NOT HELD BY A HELD ONE BESIDE IT', async () => {
  const spy = spyBridge()
  const time = heldClock()
  const store = createModuleStore({ bridge: spy.bridge, schedule: spy.schedule, clock: time.clock })
  store.subscribe('loot', () => undefined, 15_000)
  await spy.reply('loot', { rows: [] }, 1)
  spy.push('loot', 2)
  spy.runFrame()
  assert.equal(spy.fetchesOf('loot'), 1, 'held')
  // The tab opens: a hold-0 reader over a held, stale entry reads at once and drops the timer.
  const off = store.subscribe('loot', () => undefined)
  assert.equal(spy.fetchesOf('loot'), 2, 'the live reader waited on the held one')
  assert.equal(time.armed(), 0, 'the held re-read was left armed')
  await spy.reply('loot', { rows: [1] }, 2)
  spy.push('loot', 3)
  spy.runFrame()
  assert.equal(spy.fetchesOf('loot'), 3, 'with a live reader every cursor is read')
  await spy.reply('loot', { rows: [1, 2] }, 3)
  // The tab closes: back to the hold.
  off()
  spy.push('loot', 4)
  spy.runFrame()
  assert.equal(spy.fetchesOf('loot'), 3)
  assert.equal(time.armed(), 1)
})

test('A HELD RE-READ THAT COMES DUE WITH NOBODY LEFT READING ASKS NOTHING', async () => {
  const spy = spyBridge()
  const time = heldClock()
  const store = createModuleStore({ bridge: spy.bridge, schedule: spy.schedule, clock: time.clock })
  const keep = store.subscribe('character', () => undefined)
  const off = store.subscribe('kills', () => undefined, 15_000)
  await spy.reply('character', {}, 1)
  await spy.reply('kills', {}, 1)
  spy.push('kills', 2)
  off()
  time.advance(15_000)
  spy.runFrame()
  assert.equal(spy.fetchesOf('kills'), 1, 'a module nobody reads was fetched')
  // …and the next reader is not handed the cached copy as current.
  store.subscribe('kills', () => undefined)
  assert.equal(spy.fetchesOf('kills'), 2)
  keep()
})
