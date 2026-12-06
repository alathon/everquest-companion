// The cursor overlay's WINDOW, 2026-12-05 (the resource diet's C1; owner: "can we draw a max of N
// times per second say 30 or 60?"). Pins: which overlays move a small window and which keep the
// game-sized one, how big the small window is for every shape, where it goes (held inside the
// EverQuest window, the shape sliding at the edge exactly as before), and the move cap, including
// the Windows timer trap a plain "16.7 ms since the last move" gate falls into.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_CURSOR_RING, MAX_RING_SIZE_PX } from '../src/shared/presencePrefs'
import { ringGeometry, ringTransform } from '../src/shared/cursorRingShape'
import {
  RING_GLOW_PX,
  RING_MOVES_PER_SECOND,
  createMovePacer,
  followPlacement,
  followSide,
  ringWindowMode
} from '../src/shared/cursorRingFollow'

const EQ = { x: 100, y: 50, width: 2560, height: 1440 }

test('the shape alone follows in a small window; the crosshair or a trail keeps the game-sized one', () => {
  assert.equal(ringWindowMode(DEFAULT_CURSOR_RING), 'follow')
  assert.equal(ringWindowMode({ ...DEFAULT_CURSOR_RING, crosshairEnabled: true }), 'cover')
  assert.equal(ringWindowMode({ ...DEFAULT_CURSOR_RING, trail: 'trail' }), 'cover')
  assert.equal(ringWindowMode({ ...DEFAULT_CURSOR_RING, trail: 'sparkles' }), 'cover')
  // A config without the newer fields (an older main, a test harness) is the shape alone.
  assert.equal(ringWindowMode({}), 'follow')
})

test('the small window holds the whole shape and its glow, for every shape and size', () => {
  for (const shape of ['circle', 'oval', 'square', 'rounded', 'diamond', 'dot', 'target', 'image'] as const) {
    for (const sizePx of [20, 44, 97, MAX_RING_SIZE_PX]) {
      const prefs = { ...DEFAULT_CURSOR_RING, shape, sizePx }
      const side = followSide(prefs)
      const g = ringGeometry(prefs)
      const half = Math.max(g.widthPx, g.heightPx) / 2 + RING_GLOW_PX
      const reach = g.rotateDeg === 0 ? half : half * Math.SQRT2
      assert.ok(side / 2 >= reach, `${shape} ${String(sizePx)}: half-side ${String(side / 2)} under ${String(reach)}`)
      assert.equal(side % 2, 0, 'even, so the centre is a whole pixel')
      assert.ok(side <= 2 * reach + 2, 'no bigger than it needs to be')
    }
  }
  // The default ring: 44 px and its glow, a few thousand pixels instead of the game's 3.7 million.
  assert.equal(followSide(DEFAULT_CURSOR_RING), 44 + 2 * RING_GLOW_PX)
})

test('away from the edges the window centres on the shape and the point it is sent never changes', () => {
  const side = followSide(DEFAULT_CURSOR_RING)
  const offset = { x: 0, y: 0 }
  const a = followPlacement({ x: 1200, y: 700 }, EQ, side, offset)
  const b = followPlacement({ x: 1215, y: 690 }, EQ, side, offset)
  assert.deepEqual(a.origin, { x: 1200 - side / 2, y: 700 - side / 2 })
  assert.deepEqual(b.origin, { x: 1215 - side / 2, y: 690 - side / 2 })
  // The same point both times: main sends the ring page nothing, so it draws nothing.
  assert.deepEqual(a.point, b.point)
  assert.deepEqual(a.point, { x: side / 2, y: side / 2 })
})

test('the shape lands on the same screen pixel the covering window drew it on, offset included', () => {
  const prefs = { ...DEFAULT_CURSOR_RING, shape: 'diamond' as const, sizePx: 45, offsetXPx: 17, offsetYPx: -33 }
  const g = ringGeometry(prefs)
  const offset = { x: 17, y: -33 }
  const side = followSide(prefs)
  for (const cursor of [{ x: 1200, y: 700 }, { x: 101, y: 51 }, { x: 2659, y: 1489 }, { x: 140, y: 1480 }]) {
    // Before: the window was the EverQuest window, the point relative to its corner.
    const cover = ringTransform(g, { x: cursor.x - EQ.x, y: cursor.y - EQ.y }, offset)
    const [cx, cy] = (/translate3d\((-?\d+)px, (-?\d+)px/.exec(cover) ?? []).slice(1).map(Number)
    // Now: the window is wherever followPlacement put it, the point relative to that.
    const at = followPlacement(cursor, EQ, side, offset)
    const now = ringTransform(g, at.point, offset)
    const [fx, fy] = (/translate3d\((-?\d+)px, (-?\d+)px/.exec(now) ?? []).slice(1).map(Number)
    assert.equal(at.origin.x + fx, EQ.x + cx, `x at ${JSON.stringify(cursor)}`)
    assert.equal(at.origin.y + fy, EQ.y + cy, `y at ${JSON.stringify(cursor)}`)
  }
})

test('at the game window edge the window stops inside it and the shape slides, clipped as before', () => {
  const side = followSide(DEFAULT_CURSOR_RING)
  const offset = { x: 0, y: 0 }
  const corner = followPlacement({ x: EQ.x + 3, y: EQ.y + 2 }, EQ, side, offset)
  assert.deepEqual(corner.origin, { x: EQ.x, y: EQ.y })
  assert.deepEqual(corner.point, { x: 3, y: 2 })
  const far = followPlacement({ x: EQ.x + EQ.width, y: EQ.y + EQ.height }, EQ, side, offset)
  assert.deepEqual(far.origin, { x: EQ.x + EQ.width - side, y: EQ.y + EQ.height - side })
  assert.deepEqual(far.point, { x: side, y: side })
  // A big offset pushes the shape past the edge: the window stays in, the shape leaves it.
  const pushed = followPlacement({ x: EQ.x + 10, y: 700 }, EQ, side, { x: -60, y: 0 })
  assert.equal(pushed.origin.x, EQ.x)
  // A game window narrower than the overlay pins it to the game's left/top edge.
  const tiny = followPlacement({ x: 120, y: 60 }, { x: 100, y: 50, width: 40, height: 30 }, side, offset)
  assert.deepEqual(tiny.origin, { x: 100, y: 50 })
})

/** Ticks at `everyMs` for `ms`, a move wanted on each: the times the pacer let through. */
function drive(hz: number, everyMs: number, ms: number, startAt = 1000): number[] {
  const pacer = createMovePacer(hz)
  const sent: number[] = []
  for (let t = startAt; t < startAt + ms; t += everyMs) {
    if (!pacer.ready(t)) continue
    pacer.spend(t)
    sent.push(t)
  }
  return sent
}

function maxInAnySecond(times: number[]): number {
  let best = 0
  for (let i = 0, j = 0; i < times.length; i++) {
    while (times[i] - times[j] >= 1000) j++
    best = Math.max(best, i - j + 1)
  }
  return best
}

test('the cap is 60 moves a second', () => {
  assert.equal(RING_MOVES_PER_SECOND, 60)
})

test('the Windows timer trap: 15.6 ms ticks still give about 60 a second, not 32', () => {
  // Main's 8 ms poll lands on the 15.6 ms Windows quantum on some machines. A gate of "1000/60 ms
  // since the last move" would refuse every other tick there (15.6 < 16.7) and halve the rate.
  const sent = drive(60, 15.625, 10_000)
  assert.ok(sent.length >= 590 && sent.length <= 601, `${String(sent.length)} moves in 10 s`)
  assert.ok(maxInAnySecond(sent) <= 61)
  const thirty = drive(30, 15.625, 10_000)
  assert.ok(thirty.length >= 295 && thirty.length <= 301, `${String(thirty.length)} moves in 10 s at 30`)
})

test('a fast poll is held to the cap, never in bursts', () => {
  for (const [hz, every] of [[60, 8], [60, 1], [30, 8], [30, 1]] as const) {
    const sent = drive(hz, every, 10_000)
    assert.ok(sent.length <= hz * 10 + 1, `${String(hz)}/s at ${String(every)} ms ticks: ${String(sent.length)}`)
    assert.ok(sent.length >= hz * 10 * 0.95, `${String(hz)}/s at ${String(every)} ms ticks: ${String(sent.length)}`)
    assert.ok(maxInAnySecond(sent) <= hz + 1)
    for (let i = 1; i < sent.length; i++) {
      assert.ok(sent[i] - sent[i - 1] >= 1000 / hz / 2, 'never two moves inside half a period')
    }
  }
})

test('a pause banks nothing, and the first move after it goes out at once', () => {
  const pacer = createMovePacer(60)
  assert.equal(pacer.ready(5000), true)
  pacer.spend(5000)
  assert.equal(pacer.ready(5005), false)
  // The mouse rests for a second: the next move is not held back...
  assert.equal(pacer.ready(6000), true)
  pacer.spend(6000)
  // ...and the second is a whole period later, not let through on credit from the pause.
  assert.equal(pacer.ready(6010), false)
  assert.equal(pacer.ready(6017), true)
})

test('a rest just under a period does not let two moves out together', () => {
  const pacer = createMovePacer(60)
  pacer.spend(0)
  // The mouse stops, then moves again 33 ms later, just inside the "keeping up" window.
  assert.equal(pacer.ready(33), true)
  pacer.spend(33)
  assert.equal(pacer.ready(34), false, 'a 1 ms tick right after must wait')
  assert.equal(pacer.ready(42), true, 'half a period later it may go')
})
