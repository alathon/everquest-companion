// moduleStore's one more ask after an empty reply (owner 2026-12-05: "sure ask once more"). A read
// main gave up on answers null; the store asks once more READ_REASK_MS later, never twice, and a
// cursor, a world change or the last reader leaving drops the waiting ask. The bridge, the frame
// and the clock are all the test's, as in moduleStoreHeld.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createModuleStore, type HeldClock, type ModuleBridge } from '../src/renderer/src/lib/moduleStore'
import { READ_REASK_MS } from '../src/shared/readReask'
import { MODULE_WORLD_CHANGED, type ModuleChanged, type ModuleSnapshot } from '../src/shared/types'

type Settle = (v: ModuleSnapshot<unknown> | null | Error) => void

/** The bridge: fetches recorded and answered by the test (null, a snapshot, or a throw), cursors pushed by it. */
function spyBridge() {
  const fetches: string[] = []
  const waiting = new Map<string, Settle[]>()
  let cursorCbs: ((c: ModuleChanged) => void)[] = []
  let armed: (() => void)[] = []
  const bridge = {
    getModuleSnapshot: (id: string) => {
      fetches.push(id)
      return new Promise<ModuleSnapshot<unknown> | null>((resolve, reject) => {
        const settle: Settle = (v) => {
          if (v instanceof Error) reject(v)
          else resolve(v)
        }
        waiting.set(id, [...(waiting.get(id) ?? []), settle])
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
  const answer = async (id: string, v: ModuleSnapshot<unknown> | null | Error): Promise<void> => {
    const next = waiting.get(id)?.shift()
    assert.ok(next, `nothing was waiting on a ${id} snapshot`)
    next(v)
    await Promise.resolve()
    await Promise.resolve()
  }
  return {
    bridge,
    fetchesOf: (id: string) => fetches.filter((f) => f === id).length,
    reply: (id: string, state: unknown, seq: number) => answer(id, { seq, state }),
    /** The reply a read main gave up on (10 s) reaches the window as. */
    timedOut: (id: string) => answer(id, null),
    threw: (id: string) => answer(id, new Error('main handler threw')),
    push: (id: string, seq: number) => {
      for (const cb of cursorCbs) cb({ moduleId: id, seq })
    },
    schedule: (run: () => void) => {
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
function fakeClock(): { clock: HeldClock; advance: (ms: number) => void; armed: () => number } {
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

function rig() {
  const spy = spyBridge()
  const time = fakeClock()
  const store = createModuleStore({ bridge: spy.bridge, schedule: spy.schedule, clock: time.clock })
  return { spy, time, store }
}

test('A TIMED-OUT READ IS ASKED ONCE MORE BY ITSELF, AND THE ANSWER IS SHOWN', async () => {
  const { spy, time, store } = rig()
  let told = 0
  const off = store.subscribe('questReads', () => (told += 1))
  await spy.timedOut('questReads')
  assert.equal(store.getSnapshot('questReads'), null)
  time.advance(READ_REASK_MS - 1)
  assert.equal(spy.fetchesOf('questReads'), 1, 'asked again before the wait was over')
  time.advance(1)
  assert.equal(spy.fetchesOf('questReads'), 2, 'a quiet log left the timed-out read unasked')
  const state = { ticks: ['Kill Lord Grimrot'] }
  await spy.reply('questReads', state, 7)
  assert.equal(store.getSnapshot('questReads'), state)
  assert.equal(told, 2)
  assert.equal(time.armed(), 0, 'an answer left a re-ask armed')
  time.advance(60_000)
  assert.equal(spy.fetchesOf('questReads'), 2)
  off()
})

test('THE RE-ASK THAT ALSO TIMES OUT ASKS NOTHING MORE: the next cursor does, as before', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('loot', () => undefined)
  await spy.timedOut('loot')
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('loot'), 2)
  await spy.timedOut('loot')
  assert.equal(time.armed(), 0, 'the re-ask armed another')
  time.advance(10 * READ_REASK_MS)
  spy.runFrame()
  assert.equal(spy.fetchesOf('loot'), 2, 'the store kept asking a module that gives nothing')
  // A new line in the log: asked at once, and that read, if it times out, gets its own one re-ask.
  spy.push('loot', 3)
  spy.runFrame()
  assert.equal(spy.fetchesOf('loot'), 3)
  await spy.timedOut('loot')
  assert.equal(time.armed(), 1)
  off()
})

test('A READ THAT THREW IS ASKED ONCE MORE TOO', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('turnins', () => undefined)
  await spy.threw('turnins')
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('turnins'), 2)
  await spy.threw('turnins')
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('turnins'), 2, 'a re-ask that threw asked again')
  off()
})

test('THE SCREEN UNMOUNTS: the waiting re-ask is dropped', async () => {
  const { spy, time, store } = rig()
  const keep = store.subscribe('character', () => undefined)
  const off = store.subscribe('gaps', () => undefined)
  await spy.timedOut('gaps')
  assert.equal(time.armed(), 1)
  off()
  assert.equal(time.armed(), 0, 'the re-ask outlived its last reader')
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('gaps'), 1, 'a module nobody reads was asked again')
  keep()
})

test('THE LAST READER ANYWHERE LEAVES: every waiting re-ask goes with the store', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('respawn', () => undefined)
  await spy.timedOut('respawn')
  off()
  assert.equal(time.armed(), 0)
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('respawn'), 1)
})

test('A LOG LINE THAT ASKS FIRST ANSWERS THE WAITING RE-ASK: one read, not two', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('progression', () => undefined)
  await spy.reply('logClock', { lastTs: 1 }, 1)
  await spy.timedOut('progression')
  assert.equal(time.armed(), 1)
  spy.push('progression', 4)
  assert.equal(time.armed(), 0, 'a cursor left the re-ask armed beside its own read')
  spy.runFrame()
  assert.equal(spy.fetchesOf('progression'), 2)
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('progression'), 2, 'the re-ask went out beside the cursor-s read')
  await spy.reply('progression', { lvl: 50 }, 4)
  assert.deepEqual(store.getSnapshot('progression'), { lvl: 50, lastTs: 1 })
  off()
})

test('A CURSOR HEARD DURING THE TIMED-OUT READ IS ASKED AT ONCE, with no re-ask beside it', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('kills', () => undefined)
  spy.push('kills', 2)
  await spy.timedOut('kills')
  assert.equal(time.armed(), 0)
  spy.runFrame()
  assert.equal(spy.fetchesOf('kills'), 2)
  off()
})

test('A WORLD CHANGE OR A NEW READER ASKS AT ONCE AND DROPS THE WAITING RE-ASK', async () => {
  const { spy, time, store } = rig()
  const off = store.subscribe('consider', () => undefined)
  await spy.timedOut('consider')
  spy.push(MODULE_WORLD_CHANGED, -1)
  assert.equal(time.armed(), 0, 'a world change left the re-ask armed')
  spy.runFrame()
  assert.equal(spy.fetchesOf('consider'), 2)
  await spy.timedOut('consider')
  // That read asked on its own reason: it gets its own one re-ask, which a new reader answers.
  assert.equal(time.armed(), 1)
  const second = store.subscribe('consider', () => undefined)
  assert.equal(spy.fetchesOf('consider'), 3)
  assert.equal(time.armed(), 0, 'a new reader left the re-ask armed beside its own read')
  time.advance(READ_REASK_MS)
  assert.equal(spy.fetchesOf('consider'), 3)
  second()
  off()
})
