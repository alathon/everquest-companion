// moduleStore, for the module whose clock rides another module's cursor (efficiency review
// 2026-12-03 #2): `progression`'s `lastTs` is announced on `logClock`, and the store puts it back
// into the progression snapshot it hands out (shared/progressionSettle.ts withLogClock). The rest
// of the store's contract is `moduleStore.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createModuleStore, type ModuleBridge } from '../src/renderer/src/lib/moduleStore'
import type { ModuleChanged, ModuleSnapshot } from '../src/shared/types'
import { LOG_CLOCK_MODULE, withLogClock } from '../src/shared/progressionSettle'

/** What main holds per module; a read answers it at the seq beside it. */
type World = Map<string, { seq: number; state: unknown }>

function harness(world: World) {
  const fetches: string[] = []
  let cursorCbs: ((c: ModuleChanged) => void)[] = []
  let charCbs: (() => void)[] = []
  let armed: (() => void)[] = []
  const bridge: ModuleBridge = {
    getModuleSnapshot: (moduleId) => {
      fetches.push(moduleId)
      return Promise.resolve<ModuleSnapshot | null>(world.get(moduleId) ?? null)
    },
    onModuleChanged: (cb) => {
      cursorCbs = [...cursorCbs, cb]
      return () => {
        cursorCbs = cursorCbs.filter((x) => x !== cb)
      }
    },
    onCharacter: (cb) => {
      const bare = (): void => {
        cb(null)
      }
      charCbs = [...charCbs, bare]
      return () => {
        charCbs = charCbs.filter((x) => x !== bare)
      }
    }
  }
  const store = createModuleStore({
    bridge,
    schedule: (run) => {
      armed = [...armed, run]
    }
  })
  /** A cursor from main, then the frame that fetches it, then the reply turns. */
  const push = async (moduleId: string, seq: number): Promise<void> => {
    for (const cb of cursorCbs) cb({ moduleId, seq })
    const due = armed
    armed = []
    for (const run of due) run()
    await settle()
  }
  return {
    store,
    fetches,
    push,
    listeners: () => cursorCbs.length + charCbs.length,
    switchCharacter: async () => {
      for (const cb of charCbs) cb()
      await settle()
    }
  }
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
}

const PROG = { killTs: [100], lastTs: 1_000 }

test('a progression reader is handed the log clock, and a clock tick fetches the clock alone', async () => {
  const world: World = new Map([
    ['progression', { seq: 10, state: PROG }],
    [LOG_CLOCK_MODULE, { seq: 10, state: { lastTs: 1_000 } }]
  ])
  const h = harness(world)
  let told = 0
  const off = h.store.subscribe('progression', () => {
    told += 1
  })
  await settle()
  assert.deepEqual([...h.fetches].sort(), [LOG_CLOCK_MODULE, 'progression'], 'the clock is read beside it')
  assert.equal(h.store.getSnapshot('progression'), PROG, 'a clock no newer than the snapshot: the snapshot itself')

  // A second of play: the clock moves, the columns do not.
  world.set(LOG_CLOCK_MODULE, { seq: 12, state: { lastTs: 2_000 } })
  const before = told
  await h.push(LOG_CLOCK_MODULE, 12)
  assert.equal(h.fetches.filter((f) => f === 'progression').length, 1, 'the columns were not fetched again')
  assert.ok(told > before, 'the reader was told the clock moved')
  const ticked = h.store.getSnapshot('progression') as typeof PROG
  assert.deepEqual(ticked, { ...PROG, lastTs: 2_000 })
  assert.equal(h.store.getSnapshot('progression'), ticked, 'one object per (snapshot, clock): identity holds')
  assert.equal(PROG.lastTs, 1_000, 'the held snapshot is not changed')

  // A kill: the columns move, and the newer of the two clocks is kept.
  const killed = { killTs: [100, 2_500], lastTs: 2_500 }
  world.set('progression', { seq: 13, state: killed })
  await h.push('progression', 13)
  assert.equal(h.store.getSnapshot('progression'), killed)
  off()
  assert.equal(h.listeners(), 0, 'the clock subscription went with the reader')
})

test('no progression yet is still null, whatever the clock says; a character switch clears both', async () => {
  const world: World = new Map([[LOG_CLOCK_MODULE, { seq: 3, state: { lastTs: 5_000 } }]])
  const h = harness(world)
  const off = h.store.subscribe('progression', () => undefined)
  await settle()
  assert.equal(h.store.getSnapshot('progression'), null)
  world.set('progression', { seq: 4, state: PROG })
  await h.push('progression', 4)
  assert.deepEqual(h.store.getSnapshot('progression'), { ...PROG, lastTs: 5_000 })
  world.clear()
  await h.switchCharacter()
  assert.equal(h.store.getSnapshot('progression'), null)
  off()
})

test('a module with no clock is handed through untouched, and reads no clock', async () => {
  const state = { zone: 'Plane of Sky', lastTs: 1 }
  const world: World = new Map([
    ['character', { seq: 1, state }],
    [LOG_CLOCK_MODULE, { seq: 1, state: { lastTs: 9_000 } }]
  ])
  const h = harness(world)
  const off = h.store.subscribe('character', () => undefined)
  await settle()
  assert.deepEqual(h.fetches, ['character'])
  assert.equal(h.store.getSnapshot('character'), state)
  off()
})

test('withLogClock: the newer lastTs wins, and nothing to say leaves the same object', () => {
  const snap = { lastTs: 1_000, killTs: [1] }
  assert.equal(withLogClock(snap, null), snap)
  assert.equal(withLogClock(snap, { lastTs: 1_000 }), snap)
  assert.equal(withLogClock(snap, { lastTs: 500 }), snap, 'a snapshot read after the clock already carries the later time')
  assert.equal(withLogClock(snap, { nope: 1 }), snap)
  assert.deepEqual(withLogClock(snap, { lastTs: 1_500 }), { lastTs: 1_500, killTs: [1] })
  assert.equal(withLogClock(null, { lastTs: 1_500 }), null)
})
