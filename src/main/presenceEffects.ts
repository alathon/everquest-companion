// ============================================================================
// presenceEffects.ts — what the presence facts DO.
// ============================================================================
//
// `presence.ts` answers "is EQ running / focused / where". This file is the only place that
// acts on those answers, and it owns exactly two behaviors:
//
//   * OVERLAY AUTO-HIDE — hide/show the floating meters per the two independent settings.
//   * THE CURSOR RING — create, position, show/hide the ring window, and run the cursor stream.
//
// The split matters: the watcher stays a pure source (spawn, parse, debounce) that can be
// reasoned about and tested without windows, and every window side effect in the feature lives
// in one file you can read top to bottom.
//
// ================================= THE PERFORMANCE CONTRACT =================================
// The owner's gate was "it can't feel like it's lagging — performance thought through by
// default". Main's half of that is five rules, all enforced here:
//
//   1. NOTHING RUNS WHEN NOTHING IS ON. `presenceNeeded()` gates the watcher itself: with the
//      ring off, both auto-hide switches at a state that needs no watcher and nothing PINNED, no
//      thread exists, no interval exists, and this file's cost is a single subscription that was
//      never made. That is the default install. (The third term is JOS-370's: a locked overlay's
//      pin reveal is a cursor hit test on the watcher thread, which is what the app has instead of
//      a system-wide mouse hook — so it is a reason to hold a watcher, and it lets go on unpin.)
//   2. THE 8 ms POLL IS THE NARROWEST GATE IN THE APP. It runs only while the ring is ENABLED
//      *and* EQ is FOCUSED *and* the SYSTEM CURSOR IS VISIBLE *and* the ring window exists.
//      Alt-tab out of the game — or hold a mouse button for mouselook, which hides the cursor —
//      and the interval is cleared, not skipped, cleared. The ring is parked with a single message on
//      the way out and reads nothing until it is active again, so a mouselook turn costs zero
//      `getCursorScreenPoint()` calls rather than one per tick of a pointer EverQuest is
//      re-centering every frame. `cursorStreamStats()` exists so that can be MEASURED rather
//      than asserted. A HISTORICAL REPLAY is one more reason to be off (JOS-62): the ring is not
//      on screen while the log is being folded, so main does not carry a 125 Hz timer through the
//      fold either. That gate is `ringDisposition` in presenceProtocol.ts. (It lost its
//      replay term in JOS-499: this process no longer folds anything, so the sampler has
//      nothing here to yield to.)
//   3. AN UNMOVED CURSOR SENDS NOTHING. The sample is compared against the last one sent and
//      dropped if identical, so a hand resting on the mouse costs one `getCursorScreenPoint()`
//      per tick and zero IPC. Reading a quest text with the ring on is free.
//   4. A MOVE IS ONE WINDOW MOVE OR ONE SMALL FRAME, NEVER A FRAME OF THE WHOLE GAME (2026-12-05,
//      the resource diet's C1). The shape alone runs in a FOLLOW window, a square just big enough
//      for it, which main moves with the pointer (`setCursorRingBounds`): the page is sent the same
//      point every sample, so it draws nothing, and the window manager moves pixels it already has.
//      Before, the window covered the game and every move was a renderer frame plus a GPU frame of
//      a 2560x1440 surface (measured: ring renderer + GPU process about 17% of one core while the
//      mouse moved, under 1% now; main pays the moves instead, about 4%; the numbers are in
//      shared/cursorRingFollow.ts). With the crosshair or a trail on, the window
//      still COVERS the game (both draw across it) and is re-bounded only when the EQ window moves.
//   5. WITH THE RING OFF, THE APP DOES NOT TOUCH THE CURSOR — the owner's ruling, 2026-08-10
//      (JOS-193). Rule 1 covers the case where NOTHING is on; this one covers the DEFAULT install,
//      where auto-hide is on and the ring is not. The watcher exists there, so it used to poll
//      `GetCursorInfo` ~69 times a second for `cursorVisible` — a fact whose only consumer in the
//      whole application is `cursorRingActive`, for a ring that does not exist. `setCursorWatch`
//      below is that gate, and it is the reason a cursor tool like Yolomouse shares the cursor
//      with nothing of ours unless the user asked for a ring.
//   6. AT MOST THE PLAYER'S MOVES PER SECOND, 60 BY DEFAULT (owner, 2026-12-05: "this isn't a FPS
//      game so they don't need 120FPS on a mouse overlay cursor ring"; then "let users set it to 15,
//      30, 45, 60, or screen repeat rate?"). The poll still asks for 8 ms (it measured 125 a second
//      on the owner's PC, so the ring drew 125 frames a second on his 164 Hz display), and `pacer`
//      lets at most `ringMovesPerSecond` of those samples move the ring, in either window shape.
//      It is asked BEFORE the pointer is read, so a refused tick costs one comparison. The rate is
//      settled in `paceRing` on presence changes and settings writes, never per sample; "Match my
//      screen" above the poll's own rate just stops refusing ticks, the poll is never sped up.
//
// The renderer's half of the contract (coalesce to rAF, compositor-only transform, never queue)
// is in `src/renderer/src/overlay/cursorRing.ts`.

import { screen, type BrowserWindow } from 'electron'
import { IPC } from '../shared/ipc'
import { logError } from './errorLog'
import { presenceSnapshot, setCursorWatch, stopPresence, subscribePresence } from './presence'
import {
  CURSOR_POLL_MS,
  cursorRingActive,
  overlaysShouldHide,
  ringDisposition
} from './presenceProtocol'
import { getCursorRing, getOverlayAutoHide } from './store'
import {
  createCursorRingWindow,
  destroyCursorRingWindow,
  getCursorRingWindow,
  onOverlayHoverStale,
  parkOverlays,
  setCursorRingBounds,
  setCursorRingVisible
} from './windows'
import {
  initOverlayHover,
  overlayHoverNeeded,
  refreshOverlayHover,
  stopOverlayHover
} from './overlayHover'
import { cursorWatchNeeded, presenceNeeded } from '../shared/presencePrefs'
import type { CursorPoint, CursorRingPrefs, PresenceState, ScreenRect } from '../shared/presencePrefs'
import { ringOffset, type RingOffset } from '../shared/cursorRingShape'
import {
  createMovePacer,
  followPlacement,
  followSide,
  ringMovesPerSecond,
  ringWindowMode,
  type FollowPlacement
} from '../shared/cursorRingFollow'

/** Where a parked ring goes when the pointer leaves the EQ window (a half-ring clipped against
 *  the window edge reads as a bug; absence reads as "not over the game"). */
const PARKED: CursorPoint = { x: -9999, y: -9999 }

let unsubscribe: (() => void) | null = null
let pollTimer: NodeJS.Timeout | null = null
/** The EQ window (DIP), cached so the hot path never asks for it: where the ring may draw. In the
 *  covering shape it is also the ring window's own rectangle. */
let eqArea: ScreenRect | null = null
/** The follow window's side and the player's offset; null while the window covers the game. */
let follow: { side: number; offset: RingOffset } | null = null
/** The ring window's rectangle as main last set it, so a follow move skips an unmoved window. */
let windowRect: ScreenRect | null = null
let lastSent: CursorPoint | null = null
/** Rule 6: at most `pacerRate` samples a second move the ring, the player's "Moves per second". */
let pacerRate = ringMovesPerSecond({})
let pacer = createMovePacer(pacerRate)
let sends = 0
let samples = 0
let moves = 0

/**
 * MEASUREMENT SEAM. `samples` counts `getCursorScreenPoint()` calls, `sends` counts IPC
 * messages actually pushed to the ring, `moves` counts follow-window moves. `streaming` says
 * whether the interval exists at all.
 *
 * This is how "the stream stops when EQ is unfocused" is proven rather than claimed: read it,
 * alt-tab away, read it again — `streaming` is false and `sends` has stopped advancing.
 */
export function cursorStreamStats(): {
  streaming: boolean
  samples: number
  sends: number
  moves: number
} {
  return { streaming: pollTimer !== null, samples, sends, moves }
}

/** Push a point to the ring unless it is already the point the ring has. Unchanged ⇒ nothing to
 *  say: this is what makes a still mouse (and a parked one, and a follow window away from the
 *  game's edge) free. Answers whether it sent. */
function sendPoint(w: BrowserWindow, next: CursorPoint): boolean {
  if (lastSent?.x === next.x && lastSent.y === next.y) return false
  lastSent = next
  sends++
  w.webContents.send(IPC.onCursorPoint, next)
  return true
}

/** One follow-mode sample: the point first (it only changes at the game's edge, and the page
 *  should start that frame as early as it can), then the window, unless it is already there. */
function followTo(w: BrowserWindow, side: number, at: FollowPlacement): boolean {
  const sent = sendPoint(w, at.point)
  const r = windowRect
  if (r?.x === at.origin.x && r.y === at.origin.y && r.width === side) return sent
  windowRect = { x: at.origin.x, y: at.origin.y, width: side, height: side }
  moves++
  setCursorRingBounds(windowRect)
  return true
}

/**
 * One cursor sample: read the pointer, then either send it to the covering window in that
 * window's own CSS px, or move the follow window to it. Kept tiny on purpose: this is the only
 * code in the app that runs at 125 Hz, and the pacer (rule 6) is asked before the pointer is read.
 *
 * BOTH READINGS ARE DIP — `screen.getCursorScreenPoint()` and the cached EQ window — so every
 * difference is a DIP offset, and it is a CSS pixel offset only while the ring window is drawn at
 * zoom 1. That is not an assumption, it is pinned at the far end (`webFrame.setZoomLevel(0)` in
 * src/preload/cursor.ts, JOS-154, with the measurement). No zoom arithmetic belongs in this
 * function, and none belongs in the follow window's rectangle either: `setBounds` takes DIP, the
 * same space the pointer was read in.
 */
function sampleCursor(): void {
  const w = getCursorRingWindow()
  const area = eqArea
  if (!w || w.isDestroyed() || !area) return
  const now = performance.now()
  if (!pacer.ready(now)) return
  samples++
  const p = screen.getCursorScreenPoint()
  const inside =
    p.x >= area.x && p.y >= area.y && p.x <= area.x + area.width && p.y <= area.y + area.height
  const f = follow
  let moved: boolean
  if (!inside) moved = sendPoint(w, PARKED)
  else if (f === null) moved = sendPoint(w, { x: p.x - area.x, y: p.y - area.y })
  else moved = followTo(w, f.side, followPlacement(p, area, f.side, f.offset))
  if (moved) pacer.spend(now)
}

/**
 * Park the ring because it is not active: one PARKED point, then silence.
 *
 * The ring window is hidden rather than destroyed, so without this it would carry the last point
 * it was told about — a stale halo for the frame between `showInactive()` and the first fresh
 * sample. Parking also settles the inside/outside question ONCE: while the ring is suppressed the
 * stream is stopped, so nothing re-evaluates the edge test against a pointer EverQuest is
 * re-centering, and a cursor sitting on the window border cannot flip the ring on and off.
 *
 * A PARK IS ONLY REAL ONCE IT IS COMPOSITED (JOS-120). This is one IPC message and the renderer
 * paints it on the next animation frame — so it does nothing at all if the window is already
 * hidden, because a hidden window produces no frames (measured: the pending frame simply waits,
 * for as long as the window stays hidden, and runs 1 ms after it is shown again — one frame too
 * late to keep the stale halo off the screen). Every caller therefore parks while the window is
 * still visible, and `ringDisposition`'s 'parked' exists so that the case that happens on every
 * click never hides the window at all.
 */
function parkRing(): void {
  const w = getCursorRingWindow()
  if (!w || w.isDestroyed()) return
  sendPoint(w, PARKED)
}

function startStream(): void {
  if (pollTimer) return
  lastSent = null
  pollTimer = setInterval(sampleCursor, CURSOR_POLL_MS)
  // A cursor poll must never be the reason the app stays alive at quit.
  pollTimer.unref?.()
}

/** Stop sampling. `lastSent` deliberately SURVIVES: the caller parks the ring next, and the
 *  dedup is what makes that park cost one message instead of one per presence transition. It is
 *  cleared by `startStream` (a fresh stream owes the renderer an unconditional first point) and
 *  by a bounds change (the point it holds describes the wrong origin). */
function stopStream(): void {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

/** Stop sampling and park the halo, leaving the window exactly where it is — the 'parked'
 *  disposition. The window stays VISIBLE on purpose: that is what lets the park actually reach
 *  the screen (see `parkRing`), and it is why a click no longer ends in a displaced ring. */
function parkRingInPlace(): void {
  stopStream()
  parkRing()
}

/**
 * Stop sampling and take the ring off screen, without touching the window itself.
 *
 * ORDER MATTERS, and it is not the order this had (JOS-120). Stop sampling FIRST so the park is
 * the last word the ring hears — and park BEFORE hiding, never after. `hide()` stops the window's
 * frames, so a park sent after it is a message the renderer records and cannot paint; the window
 * then keeps its last composited surface, and the next `showInactive()` puts the old halo back on
 * screen for a frame. Parking first gives the renderer a visible window to paint into.
 *
 * Exported because session.ts needs exactly this on the way INTO a historical replay (JOS-62) —
 * and only this. `refreshPresenceEffects` would be the symmetric-looking call and is the wrong
 * one there: at cold start the replay begins before `initPresenceEffects` has run, and a full
 * re-evaluation would spawn the presence watcher child early, during the fold, which is the
 * opposite of the point. On the way OUT the full pass is exactly right, and that is what
 * session.ts calls.
 */
export function suspendCursorStream(): void {
  stopStream()
  parkRing()
  setCursorRingVisible(false)
}

/** Fold the current presence + settings into the ring window's existence, bounds and stream. */
function applyRing(state: PresenceState): void {
  const ring = getCursorRing()
  const bounds = state.eqBounds
  // THE 8 ms POLL'S GATE, in one pure decision (presenceProtocol.ts ringDisposition): the feature
  // switch, whether we know where to put the ring, whether it is active right now, and whether a
  // historical replay is folding. The last of those is JOS-62's half — main must not be carrying
  // a 125 Hz timer while it is slicing the log, and the ring is not on screen to need one.
  const disposition = ringDisposition({
    enabled: ring.enabled,
    hasBounds: bounds !== null,
    active: cursorRingActive(state, ring),
    // Asked SEPARATELY from `active`, not derived from it: it is the difference between "the
    // pointer is gone" (park in place) and "the game is gone" (take the window off screen).
    focused: state.eqFocused,
  })
  if (disposition === 'off') {
    stopStream()
    forgetRingWindow()
    destroyCursorRingWindow()
    return
  }
  // 'suspended' — the ring is on, but the EQ window has never been seen this session (there is
  // nowhere to put it, and inventing a rectangle would put a halo over the desktop; a watcher
  // that DIES lands here too, with a live ring window, so it parks like any other deactivation)
  // or a replay is folding. Either way the window is NOT created: a page load for a window that
  // will not be shown is main-process work at the one moment there is none to spare, and the
  // fold's end re-runs this whole pass. The `bounds === null` half is also what proves the
  // rectangle below is real.
  if (disposition === 'suspended' || bounds === null) {
    suspendCursorStream()
    return
  }
  placeRingWindow(ring, bounds)
  paceRing(ring, bounds)
  if (disposition === 'run') {
    setCursorRingVisible(true)
    startStream()
    return
  }
  if (disposition === 'parked') {
    // 'parked' — EverQuest still owns the screen, there is just no pointer to ring (mouselook, or
    // any mouse button held in the world view). The window is left VISIBLE and merely emptied:
    // this is the transition that happens on every click, and hiding for it is what put a stale
    // halo back on screen a frame later (JOS-120, presenceProtocol.ts ringDisposition).
    parkRingInPlace()
    return
  }
  // 'idle' — warm and positioned, but not on screen and not sampling.
  suspendCursorStream()
}

function sameRect(a: ScreenRect | null, b: ScreenRect | null): boolean {
  if (a === null || b === null) return a === b
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

/** The ring window is gone (or about to be): nothing of its shape or place is still true. */
function forgetRingWindow(): void {
  eqArea = null
  follow = null
  windowRect = null
}

/**
 * Give the ring window the shape this config needs (shared/cursorRingFollow.ts) over this EQ
 * window, creating it if it does not exist. Runs on every presence change and every settings write;
 * idempotent, so a pass that changed nothing moves nothing.
 *
 * Covering: the window is the EQ window, re-bounded only when that moves (rule 4). Following: a
 * square of the shape's size, left where it is (a size change keeps its centre) and held inside the
 * EQ window; the next sample puts it under the pointer.
 *
 * WHAT THE PAGE IS HOLDING GOES STALE when the shape or the EQ window changes: its last point was
 * relative to the old window. A change of SHAPE parks it first, while the window is still the old
 * one, so a follow point is never drawn at the corner of a game-sized window for a frame (or the
 * reverse); any other change just owes the page a fresh point, which the next sample sends.
 */
function placeRingWindow(ring: CursorRingPrefs, area: ScreenRect): void {
  const want = ringWindowMode(ring) === 'follow' ? { side: followSide(ring), offset: ringOffset(ring) } : null
  const prev = windowRect
  if (prev !== null && (want === null) !== (follow === null)) parkRing()
  else if (!sameFollow(want) || !sameRect(eqArea, area)) lastSent = null
  eqArea = area
  follow = want
  windowRect = want === null ? area : keptFollowRect(prev, want.side, area)
  createCursorRingWindow(windowRect)
}

/**
 * Rule 6's rate for this config over this EQ window: the player's setting, and for "Match my
 * screen" the refresh rate of the display the game is on (`getDisplayMatching`, the display that
 * holds most of it), asked only for that setting. Runs with `placeRingWindow`, so a settings write
 * or the game moving to another screen takes effect at once, and a sample never asks. A changed
 * rate gets a fresh pacer; an unchanged one keeps its grid.
 */
function paceRing(ring: CursorRingPrefs, area: ScreenRect): void {
  const screenHz = ring.movesPerSecond === 'screen' ? screen.getDisplayMatching(area).displayFrequency : undefined
  const hz = ringMovesPerSecond(ring, screenHz)
  if (hz === pacerRate) return
  pacerRate = hz
  pacer = createMovePacer(hz)
}

/** Is `want` the follow shape the window already has (both covering counts as the same)? */
function sameFollow(want: { side: number; offset: RingOffset } | null): boolean {
  const f = follow
  if (want === null || f === null) return want === f
  return want.side === f.side && want.offset.x === f.offset.x && want.offset.y === f.offset.y
}

/** The follow window's rectangle for a new side or EQ window: around its old centre (the EQ
 *  window's centre if there was none), held inside the EQ window. */
function keptFollowRect(prev: ScreenRect | null, side: number, area: ScreenRect): ScreenRect {
  const centre: CursorPoint =
    prev === null
      ? { x: area.x + Math.round(area.width / 2), y: area.y + Math.round(area.height / 2) }
      : { x: prev.x + Math.round(prev.width / 2), y: prev.y + Math.round(prev.height / 2) }
  const at = followPlacement(centre, area, side, { x: 0, y: 0 })
  return { x: at.origin.x, y: at.origin.y, width: side, height: side }
}

/** The subscriber. Runs on every presence CHANGE (and once on subscribe). Presence PARKS the
 *  overlays rather than hiding them (JOS-427, windows.ts `parkOverlays`) — a hidden window stops
 *  compositing and its re-show strobes a stale frame; a parked one is an opacity flip. */
function onPresence(state: PresenceState): void {
  try {
    parkOverlays(overlaysShouldHide(state, getOverlayAutoHide()))
    applyRing(state)
    // The hot zones depend on presence through EXACTLY ONE thing, and since the 2026-08-24 ruling
    // that is the PARK decided on the line above: an overlay the auto-hide preferences took off
    // screen retracts every rectangle it holds. EQ merely holding the foreground moves nothing here
    // any more (overlayHotZone.ts `overlayWantsHoverZones` states why) — so this call is the pass
    // that publishes what a park/unpark implies, and on any other presence edge it publishes
    // nothing at all.
    refreshOverlayHover()
  } catch (err) {
    // A window that died between the check and the call must not kill the watcher pump.
    logError('main:presenceEffects', err)
  }
}

/**
 * Re-evaluate everything: whether the watcher is needed at all, and — if it is — what the
 * current facts imply. Called at startup and after every settings write, which is the ONLY way
 * either setting changes.
 *
 * Turning the last consumer off is the interesting path: it kills the child process, then
 * RESTORES the pre-feature world (overlays visible, ring gone) rather than freezing whatever
 * the last presence transition happened to leave behind. A user who switches auto-hide off
 * while their overlays are hidden must get them back immediately.
 */
export function refreshPresenceEffects(): void {
  const ring = getCursorRing()
  // THE THIRD REASON A WATCHER CAN BE NEEDED (JOS-370): a LOCKED overlay's pin is revealed by a
  // cursor hit test that runs on the watcher thread, so a pinned meter keeps the watcher alive even
  // with presence switched off entirely — and lets it go again the moment it is unpinned. See
  // `presenceNeeded`, which states the trade.
  const needed = presenceNeeded(ring, getOverlayAutoHide(), overlayHoverNeeded())
  if (!needed) {
    unsubscribe?.()
    unsubscribe = null
    stopStream()
    forgetRingWindow()
    destroyCursorRingWindow()
    parkOverlays(false)
    stopOverlayHover()
    return
  }
  initOverlayHover()
  // THE CURSOR GATE, SET BEFORE THE WATCHER CAN EXIST (JOS-193). This is the only place in the app
  // that reads `cursorRing.enabled` for this purpose, and it runs before the `subscribePresence`
  // below — so the very first watcher of a session is already told whether it may call
  // `GetCursorInfo`, and there is no window in which a default-install watcher polls a cursor for
  // a ring that is off. On a later call it is the live toggle: `setCursorWatch` replaces the
  // running thread when the answer changes.
  setCursorWatch(cursorWatchNeeded(ring))
  // Push the (possibly resized) ring config to a live ring window so a Preferences slider
  // resizes the halo under the user's pointer instead of on the next restart.
  getCursorRingWindow()?.webContents.send(IPC.onCursorRingConfig, ring)
  if (!unsubscribe) {
    // subscribePresence fires the callback immediately with what is already known, so this
    // single call both starts the watcher and applies the current state.
    unsubscribe = subscribePresence(onPresence)
    return
  }
  onPresence(presenceSnapshot())
}

/**
 * Guard for the one re-entrant path this file has (JOS-370). `refreshPresenceEffects` can park the
 * overlays, parking calls `setOverlayIgnoreMouse`, and that is exactly the signal that says the hot
 * zones may have moved — which would call back in here. One level of that is harmless and a loop is
 * not, so the re-entry is dropped: whatever it would have recomputed, the pass already in flight is
 * about to.
 */
let refreshingForOverlays = false

/**
 * Start the presence-driven features. Called once from the composition root, after the windows
 * exist. A no-op posture (both settings off, nothing pinned) costs one store read.
 *
 * IT IS ALSO WHERE THE OVERLAY SIGNAL IS WIRED, and the direction matters: `windows.ts` publishes
 * "an overlay's click-through state changed" as a REGISTRATION rather than an import (see
 * `onOverlayHoverStale` there), so this file — which already depends on both windows and the hover
 * publisher — is the one place that can join them without closing a cycle. A lock toggle therefore
 * re-runs the whole pass: the watcher ref-count may have changed (a pinned overlay is a reason on
 * its own) and so may the rectangles.
 */
export function initPresenceEffects(): void {
  onOverlayHoverStale(() => {
    if (refreshingForOverlays) return
    refreshingForOverlays = true
    try {
      refreshPresenceEffects()
    } finally {
      refreshingForOverlays = false
    }
  })
  refreshPresenceEffects()
}

/** Full teardown (app quit). */
export function stopPresenceEffects(): void {
  unsubscribe?.()
  unsubscribe = null
  stopStream()
  forgetRingWindow()
  destroyCursorRingWindow()
  stopOverlayHover()
  stopPresence()
}
