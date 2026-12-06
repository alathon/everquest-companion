// cursorRingFollow.ts — where the cursor overlay's WINDOW goes, and how often it may move (2026-12-05,
// docs/community/audits/2026-12-05-resource-diet.md C1). The owner: "see if you can reduce that ...
// and also, can we draw a max of N times per second say 30 or 60? this isn't a FPS game so they don't
// need 120FPS on a mouse overlay cursor ring right?"
//
// TWO WINDOW SHAPES, ONE PAGE. The ring window's page is the same in both: it draws the shape at the
// point it is sent, in its own CSS px (renderer/src/overlay/cursorRing.ts). What differs is the window
// main puts that page in:
//
//   follow  a square just big enough for the shape and its glow, MOVED by main with the pointer. The
//           point main sends is then the same on every sample (the window's centre less the player's
//           offset), so the page is sent nothing and draws nothing: a move is the window manager
//           shifting pixels it already has. The shape alone, the default overlay, runs here.
//   cover   the window covers the EverQuest window and the shape moves inside it: a renderer frame
//           and a GPU frame of the whole game-sized surface per move (the only mode before
//           2026-12-05). The crosshair spans the game and the trail draws a path behind the pointer,
//           so either one switched on keeps this mode.
//
// THE EDGE. A follow window is held inside the EverQuest window, so near the game's edge the window
// stops and the shape slides inside it, clipped at the edge exactly where the covering window clipped
// it; only there does a move cost a renderer frame.
//
// THE CAP. Main reads the pointer every 8 ms (presenceProtocol.ts CURSOR_POLL_MS; measured 125 a
// second on the owner's PC, 2026-12-05, against a 164 Hz display, so the ring drew 125 frames a
// second). `createMovePacer` lets at most `ringMovesPerSecond(prefs)` of those samples move the
// ring, in either mode: the player's "Moves per second" (15, 30, 45, 60 by default, or "Match my
// screen"; owner, 2026-12-05: "let users set it to 15, 30, 45, 60, or screen repeat rate?").
//
// A RATE ABOVE THE POLL'S OWN is the poll's rate. "Match my screen" on a 144, 164 or 240 Hz display
// asks for more moves than the 8 ms poll has samples (about 125 a second with a 1 ms system timer,
// about 64 with the 15.6 ms one); the pacer then refuses nothing and the overlay moves on every
// sample, as it did before the cap. The poll is never made faster for it, so nothing spins.
//
// MEASURED 2026-12-05 (tests/e2e/cursorRingProbe.mts, the production build, the EQ window faked
// 2560x1440 off screen, a synthetic pointer moving the whole time; added CPU while moving, % of one
// core, median of 3 x 20 s against still phases):
//
//                                ring renderer  GPU process  main          page frames/s
//   before, shape alone (cover)      6.8           10.9        ~0            ~112
//   follow, 60 moves/s               0.4-0.7       ~0          4.2-4.6       0
//   follow, 30 moves/s               0.2           ~0          2.0           0
//   before, crosshair (cover)        6.5           10.7        ~0            ~112
//   cover, 60/s                      5.8            7.4        0.7           60
//   cover, 30/s                      2.7            2.5        ~0            30
//
// The GPU process's GPU time while moving: +0.42% before, 0.00 following. Main's share is a
// window-manager round trip per move: 359 us of CPU each, timed (a covering move's IPC send is
// 10 us), so main takes on about a quarter of what the other two give up. Off screen, the probe
// cannot see the desktop compositor's share or how smooth the ring looks.
//
// No DOM, no Electron: numbers, so the node tests hold every case (tests/cursorRingFollow.test.mts).

import { crosshairOf } from './cursorCrosshair'
import { ringGeometry } from './cursorRingShape'
import { normalizeRingMoveRate, normalizeTrailMode } from './presencePrefs'
import type { RingOffset } from './cursorRingShape'
import type { CursorPoint, CursorRingPrefs, ScreenRect } from './presencePrefs'

export type RingWindowMode = 'follow' | 'cover'

/** Follow, unless the crosshair or a trail is on: both draw across the game, not around the pointer. */
export function ringWindowMode(prefs: Partial<Pick<CursorRingPrefs, 'crosshairEnabled' | 'trail'>>): RingWindowMode {
  return crosshairOf(prefs).on || normalizeTrailMode(prefs.trail) !== 'off' ? 'cover' : 'follow'
}

/**
 * Room kept around the shape for its glow, each side, px. cursor.html draws `0 0 14px 4px` around the
 * ring: a 4 px spread, then a blur of sigma 7 px, which is under 0.4% of its 0.28 alpha (about 0.3 of
 * 255) 21 px out. 4 + 21 = 25, plus the 1 px contour.
 */
export const RING_GLOW_PX = 26

/** The follow window's side, px: the shape's box (its diagonal when turned) and the glow, even so the
 *  centre is a whole pixel. Recomputed only when the config changes. */
export function followSide(prefs: Parameters<typeof ringGeometry>[0]): number {
  const g = ringGeometry(prefs)
  const half = Math.max(g.widthPx, g.heightPx) / 2 + RING_GLOW_PX
  const reach = g.rotateDeg === 0 ? half : half * Math.SQRT2
  return 2 * Math.ceil(reach)
}

/** One follow-mode sample: the window's top-left (screen DIP) and the point the ring page is sent. */
export interface FollowPlacement {
  origin: CursorPoint
  point: CursorPoint
}

function held(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/**
 * Where the follow window goes for a pointer inside the EverQuest window `area`: centred on where the
 * shape is drawn (pointer plus offset), then held inside `area` (a game window narrower than the
 * overlay pins it to the game's left or top edge). All whole numbers: the cursor and `area` are DIP
 * integers, `side` is even and the offset whole.
 */
export function followPlacement(cursor: CursorPoint, area: ScreenRect, side: number, offset: RingOffset): FollowPlacement {
  const x = held(cursor.x + offset.x - side / 2, area.x, area.x + area.width - side)
  const y = held(cursor.y + offset.y - side / 2, area.y, area.y + area.height - side)
  return { origin: { x, y }, point: { x: cursor.x - x, y: cursor.y - y } }
}

/** What "Match my screen" uses when the display's refresh rate is unknown (Electron answers 0). */
export const FALLBACK_SCREEN_HZ = 60

/** The highest screen rate taken at its word, so the pacer's period never drops under 1 ms. A rate
 *  this high is the poll's rate anyway (the header, "A rate above the poll's own"). */
export const MAX_SCREEN_HZ = 1000

/**
 * The cap, 2026-12-05: at most this many ring moves (follow) or frames (cover) a second. The
 * player's setting (`movesPerSecond`, 60 when missing or unknown); for "Match my screen",
 * `screenHz`, the refresh rate of the display the EverQuest window is on (Electron's
 * `Display.displayFrequency`), whole, at most MAX_SCREEN_HZ, or 60 when it is not a rate at all.
 */
export function ringMovesPerSecond(prefs: Partial<Pick<CursorRingPrefs, 'movesPerSecond'>>, screenHz?: number): number {
  const rate = normalizeRingMoveRate(prefs.movesPerSecond)
  if (rate !== 'screen') return rate
  if (screenHz === undefined || !Number.isFinite(screenHz) || screenHz < 1) return FALLBACK_SCREEN_HZ
  return Math.min(MAX_SCREEN_HZ, Math.round(screenHz))
}

/** The cap as a gate on the sampler: ask `ready` before reading the pointer, `spend` when a move went out. */
export interface MovePacer {
  ready(now: number): boolean
  spend(now: number): void
}

/**
 * At most `perSecond` moves a second, `now` in ms on a monotonic clock.
 *
 * NOT "a period since the last move": main's 8 ms timer lands on the 15.6 ms Windows quantum on some
 * machines, and 15.6 < 16.7 would refuse every other tick there, 32 moves a second for a cap of 60.
 * The slots are kept on a grid instead: while moves keep coming, the next slot is one period after the
 * last SLOT, so a tick a little late for one slot still takes the next on time; after a pause the grid
 * restarts at the move, so a resting mouse banks nothing. Half a period between any two moves holds a
 * fast timer to the cap without bursts.
 */
export function createMovePacer(perSecond: number): MovePacer {
  const period = 1000 / perSecond
  let next = -Infinity
  let last = -Infinity
  return {
    ready: (now) => now >= next && now - last >= period / 2,
    spend: (now) => {
      next = now - next < period ? next + period : now + period
      last = now
    }
  }
}
