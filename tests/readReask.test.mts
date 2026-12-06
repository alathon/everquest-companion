// shared/readReask.ts: one more ask after an empty reply (owner 2026-12-05: "sure ask once more").
// The rule both read layers share, on node's fake timers: the default timer is the real setTimeout.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createReadReask, READ_REASK_MS, type ReadReask } from '../src/shared/readReask'

/** A reader whose re-ask sends a read, as both read layers' do, and counts them. */
function reader(): { reask: ReadReask; asks: () => number } {
  let asks = 0
  const reask: ReadReask = createReadReask(() => {
    asks += 1
    reask.sent(true)
  })
  return { reask, asks: () => asks }
}

test('READ_REASK_MS sits in the asked range: a few seconds, 3 to 5', () => {
  assert.ok(READ_REASK_MS >= 3_000 && READ_REASK_MS <= 5_000)
})

test('AN EMPTY ANSWER ASKS ONCE MORE; THE RE-ASK-S OWN EMPTY ANSWER ASKS NOTHING', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reask, asks } = reader()
  reask.sent(false)
  reask.settled(true)
  t.mock.timers.tick(READ_REASK_MS - 1)
  assert.equal(asks(), 0)
  t.mock.timers.tick(1)
  assert.equal(asks(), 1)
  reask.settled(true)
  t.mock.timers.tick(READ_REASK_MS * 10)
  assert.equal(asks(), 1, 'the re-ask asked again')
})

test('AN ANSWER, A READ SENT FIRST, OR A CANCEL DROPS THE WAITING RE-ASK', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reask, asks } = reader()
  for (const drop of [() => { reask.sent(false) }, () => { reask.cancel() }]) {
    reask.sent(false)
    reask.settled(true)
    drop()
    t.mock.timers.tick(READ_REASK_MS)
  }
  // An answer to a read asked on its own reason only clears; so does the re-ask's answer.
  reask.sent(false)
  reask.settled(false)
  t.mock.timers.tick(READ_REASK_MS)
  assert.equal(asks(), 0)
})

test('A READ ASKED ON ITS OWN REASON AFTER A FAILED RE-ASK GETS ITS OWN ONE RE-ASK', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reask, asks } = reader()
  reask.sent(false)
  reask.settled(true)
  t.mock.timers.tick(READ_REASK_MS)
  reask.settled(true)
  // A cursor: a new read, not the re-ask.
  reask.sent(false)
  reask.settled(true)
  t.mock.timers.tick(READ_REASK_MS)
  assert.equal(asks(), 2)
})

test('NEVER STACKED: one read settled twice still arms one re-ask, not two', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reask, asks } = reader()
  reask.sent(false)
  reask.settled(true)
  reask.settled(true)
  t.mock.timers.tick(READ_REASK_MS * 10)
  assert.equal(asks(), 1, 'two re-asks were armed side by side')
})

test('the timer is injectable: a fake one sees the wait and the cancel', () => {
  const armed: { ms: number; off: boolean }[] = []
  const reask = createReadReask(() => undefined, (ms) => {
    const timer = { ms, off: false }
    armed.push(timer)
    return () => {
      timer.off = true
    }
  })
  reask.sent(false)
  reask.settled(true)
  assert.deepEqual(armed.map((x) => x.ms), [READ_REASK_MS])
  reask.cancel()
  assert.equal(armed[0]?.off, true)
})
