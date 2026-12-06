// useOverlayModule's one more ask after an empty reply (owner 2026-12-05: "sure ask once more"), as
// the main window's store does (moduleStoreReask.test.mts). The hook runs for real on `hookHost`,
// over a fake bridge, on node's fake timers.

import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mountHook, type HookHost } from './hookHost.mjs'
import { useOverlayModule } from '../src/renderer/src/overlay/useOverlayModule'
import { READ_REASK_MS } from '../src/shared/readReask'
import type { ModuleChanged } from '../src/shared/types'

type Rows = readonly string[]
const EMPTY: Rows = []

/** Let every settled promise run its continuations (setImmediate is not faked). */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

interface Rig {
  readonly host: HookHost<Rows>
  /** Every snapshot ask still unanswered, oldest first. */
  readonly asks: ((snap: { seq: number; state: Rows } | null) => Promise<void>)[]
  /** How many snapshots were asked for in all. */
  asked(): number
  changed(c: ModuleChanged): void
}

async function rig(t: TestContext): Promise<Rig> {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const asks: Rig['asks'] = []
  let count = 0
  let onChanged: (c: ModuleChanged) => void = () => undefined
  const eqOverlay = {
    getModuleSnapshot: () =>
      new Promise((resolve) => {
        count += 1
        asks.push(async (snap) => {
          resolve(snap)
          await settle()
        })
      }),
    onModuleChanged: (cb: (c: ModuleChanged) => void) => {
      onChanged = cb
      return () => undefined
    },
    onCharacter: () => () => undefined,
    logReadReport: () => Promise.resolve({ logFile: 'eqlog_Aye_freeport.txt' })
  }
  ;(globalThis as { window?: unknown }).window = { eqOverlay }
  const host = mountHook(() => useOverlayModule<Rows>('respawn', EMPTY))
  await settle()
  return {
    host,
    asks,
    asked: () => count,
    changed: (c) => {
      onChanged(c)
    }
  }
}

async function answer(r: Rig, snap: { seq: number; state: Rows } | null): Promise<void> {
  const next = r.asks.shift()
  assert.ok(next, 'nothing was asked')
  await next(snap)
}

test('AN OVERLAY-S TIMED-OUT READ IS ASKED ONCE MORE BY ITSELF, AND THE ROWS COME', async (t) => {
  const r = await rig(t)
  await answer(r, null)
  t.mock.timers.tick(READ_REASK_MS - 1)
  assert.equal(r.asked(), 1)
  t.mock.timers.tick(1)
  assert.equal(r.asked(), 2, 'a quiet log left the overlay empty')
  await answer(r, { seq: 3, state: ['Lord Grimrot'] })
  assert.deepEqual(r.host.render(), ['Lord Grimrot'])
  t.mock.timers.tick(READ_REASK_MS * 10)
  assert.equal(r.asked(), 2, 'an answer was asked again')
  r.host.unmount()
})

test('THE OVERLAY-S RE-ASK THAT ALSO COMES BACK EMPTY ASKS NOTHING MORE', async (t) => {
  const r = await rig(t)
  await answer(r, null)
  t.mock.timers.tick(READ_REASK_MS)
  await answer(r, null)
  t.mock.timers.tick(READ_REASK_MS * 10)
  assert.equal(r.asked(), 2)
  assert.deepEqual(r.host.render(), EMPTY)
  r.host.unmount()
})

test('CLOSING THE OVERLAY DROPS ITS WAITING RE-ASK', async (t) => {
  const r = await rig(t)
  await answer(r, null)
  r.host.unmount()
  t.mock.timers.tick(READ_REASK_MS)
  assert.equal(r.asked(), 1, 'a closed overlay asked again')
})

test('A LOG LINE THAT ASKS FIRST ANSWERS THE OVERLAY-S WAITING RE-ASK', async (t) => {
  const r = await rig(t)
  await answer(r, null)
  r.changed({ moduleId: 'respawn', seq: 2 })
  assert.equal(r.asked(), 2)
  t.mock.timers.tick(READ_REASK_MS)
  assert.equal(r.asked(), 2, 'the re-ask went out beside the cursor-s read')
  await answer(r, { seq: 2, state: ['a'] })
  assert.deepEqual(r.host.render(), ['a'])
  r.host.unmount()
})
