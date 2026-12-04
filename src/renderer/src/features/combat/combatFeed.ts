// combatFeed — how the Combat tab's snapshot poll decides what to draw, kept out of the hook so the
// rules are testable without a DOM.
//
// A tester's report (2026-10-20): the Combat tab said "Reading log…" each time it was opened, and
// for long stretches after. The engine had read the log long before; three things in the poll
// made it look otherwise:
//
//   1. THE TAB FORGOT ITS LAST ANSWER. App unmounts a view on every switch away, `snap` started at
//      `null`, and the view draws `null` as "Reading log…" until the first round trip lands. The
//      last good answer is now KEPT across mounts, per world (App's `viewKey`: the log path and its
//      rebuild count), so a revisit paints at once and a character switch never paints the
//      previous character's fights.
//   2. ONE SLOW ANSWER BLANKED THE TAB. Main answers a request the engine could not serve in time
//      with an empty `hydrating` stand-in (`ipc/world.ts emptyCombat`), and the view believed it.
//      Once a world has a real answer, a `hydrating` one never replaces it (owner, 2026-10-20:
//      "show the data and then have each element update as we get the correct data in with a
//      loading indicator somewhere but don't blank the screen"): the last real answer stays drawn
//      and the feed says `updating` until a real one lands. Only a world with no real answer yet
//      draws "Reading log…".
//   3. THE POLLS PILED UP. A one-second interval plus the activity ping fired a new request
//      whether or not the last had come back, so on a slow machine they queued behind each other
//      until they ran into main's two-second deadline, which is (2). `coalesced` keeps one request
//      in flight and runs at most one more after it.
//
// AND A SETTLED FIGHT NO LONGER REDRAWS ON EVERY POLL (efficiency review, 2026-12-03). The poll
// keeps asking after a fight ends (each second for 30 s, then every 10 s), and each identical answer
// was a new object, so the whole tab re-rendered to draw the same thing. A surface may pass
// `holdSameMs`: an answer equal to the one on screen (`sameSnapshot`, a deep compare: the snapshot
// has no revision to compare instead) is then not handed over until that long after the last one
// was. The Overview reads nothing off the wall clock and holds it for good; the Combat tab's age
// labels ("4 minutes ago") are drawn at render time, so it re-renders an equal answer every 10 s,
// the bound its idle poll already sets for them.

import type { CombatSnapshot } from '@shared/combat'

interface Kept {
  world: string
  snap: CombatSnapshot
}

/** What a surface draws: the snapshot, and whether a newer one is still being waited for. */
export interface FeedView {
  snap: CombatSnapshot | null
  /** a real answer is on screen but the latest poll could not get a fresh one */
  updating: boolean
}

/**
 * The last real answer of any mount, for the next mount of the same world — one per SURFACE,
 * because the Combat tab and the Overview ask with different options and must never paint each
 * other's answer.
 */
const kept = new Map<string, Kept>()

/** What a new mount may draw before its first answer: the last real one of this world, if any. */
export function keptSnapshot(world: string, surface = 'combat'): CombatSnapshot | null {
  const k = kept.get(surface)
  return k?.world === world ? k.snap : null
}

/** Test seam: forget the kept answers. */
export function forgetKept(): void {
  kept.clear()
}

/**
 * Deep equality over a structured-clone value (what an IPC answer is: plain objects, arrays and
 * primitives). Stops at the first difference, so a moving fight costs a few comparisons (~0.03 ms
 * measured); an equal answer is walked whole, 1.3-1.5 ms with a 5,000-instant timeline, against a
 * re-render of the whole tab.
 */
export function sameSnapshot(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && sameArray(a, b)
  return sameRecord(a as Record<string, unknown>, b as Record<string, unknown>)
}

function sameArray(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (!sameSnapshot(a[i], b[i])) return false
  return true
}

function sameRecord(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  for (const k of ka) if (!(k in b) || !sameSnapshot(a[k], b[k])) return false
  return true
}

/** A surface's choice about equal answers (see the header). Absent: every answer is handed over. */
export interface FeedHold {
  /** How long an answer equal to the one on screen may go un-drawn; `Infinity` for good. */
  holdSameMs: number
  /** The clock, for the tests. */
  now?: () => number
}

/**
 * The feed of one mount: takes each answer and calls `show` with what to draw. A real answer is
 * drawn and kept; a `hydrating` one keeps the last real answer of this world on screen, marked
 * `updating`, and is drawn as itself only when this world has none. With `hold`, an answer equal
 * to the last one drawn is skipped until `hold.holdSameMs` after that draw.
 */
export function createFeed(
  world: string,
  show: (v: FeedView) => void,
  surface = 'combat',
  hold?: FeedHold
): (s: CombatSnapshot) => void {
  let last: FeedView | null = null
  let lastAt = 0
  const now = hold?.now ?? Date.now
  const draw = (v: FeedView): void => {
    if (hold && last !== null && last.updating === v.updating && now() - lastAt < hold.holdSameMs && sameSnapshot(last.snap, v.snap)) {
      return
    }
    last = v
    lastAt = now()
    show(v)
  }
  return (s) => {
    const k = kept.get(surface)
    if (!s.hydrating) {
      kept.set(surface, { world, snap: s })
      draw({ snap: s, updating: false })
    } else if (k?.world === world) {
      draw({ snap: k.snap, updating: true })
    } else {
      draw({ snap: s, updating: false })
    }
  }
}

/**
 * `run`, at most one at a time: a call while one is in flight asks for ONE more run after it, however
 * many calls arrive meanwhile. A failed run is dropped; the next interval tries again.
 */
export function coalesced(run: () => Promise<void>): () => void {
  let inFlight = false
  let again = false
  const go = async (): Promise<void> => {
    if (inFlight) {
      again = true
      return
    }
    inFlight = true
    try {
      do {
        again = false
        await run().catch(() => undefined)
      } while (again)
    } finally {
      inFlight = false
    }
  }
  return () => void go()
}
