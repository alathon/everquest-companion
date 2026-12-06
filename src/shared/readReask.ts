// readReask.ts - one more ask, by itself, after a module read came back with nothing (2026-12-05).
//
// Owner, asked whether a screen whose read to the engine timed out should ask once more on its own
// a few seconds later instead of waiting for new log lines: "sure ask once more".
//
// A read main gave up on (serveShim.ts MODULE_TIMEOUT_MS, 10 s) reaches a window as a reply with NO
// SNAPSHOT, the same shape as "the engine is not live yet" or "no engine on this launch"; a window
// cannot tell them apart and does not try. So the rule is on the shape: a read that came back with
// no snapshot (or threw) asks once more after `READ_REASK_MS`. That ask, if it too comes back with
// nothing, asks nothing more: the window waits for the module's next cursor, as before. Any other
// read that goes out first answers the waiting re-ask instead (a cursor, a new reader, a world
// change); the reader leaving drops it; an answer clears it. One re-ask per read that went out on
// its own reasons: it can never loop and never stack. On an engine that is not live the extra ask
// is answered by main at once, without the engine, so it costs one IPC per watched module.
//
// The two read layers use it: the main window's store (renderer/src/lib/moduleStore.ts) and the
// overlay windows' hook (renderer/src/overlay/useOverlayModule.ts). `tests/readReask.test.mts`.

/**
 * How long after the empty reply the one re-ask goes out. 4 s: the timed-out reads it is for were
 * the tail of the go-live burst (slow-reads.log 2026-12-06 02:24Z on the owner's machine: nine
 * module reads timed out at 10 s, the slowest that answered took 9 s), so 4 s past the timeout the
 * engine has been past that burst for ~5 s and main's own stalls of the same minute (event loop held
 * up to 1.4 s, a 1.5 s collection) have passed; and the worst case, both asks timing out, keeps
 * "Ticks and numbers will fill in" under half a minute (logReadWords.ts LOG_FILL_DEADLINE_MS).
 */
export const READ_REASK_MS = 4_000

/** A one-shot timer: run `run` after `ms`, and return its cancel. */
export type ReaskTimer = (ms: number, run: () => void) => () => void

const realTimer: ReaskTimer = (ms, run) => {
  const t = setTimeout(run, ms)
  return () => {
    clearTimeout(t)
  }
}

/** One reader's re-ask (one module entry, one overlay hook). */
export interface ReadReask {
  /** A read goes out; `again` says it IS the re-ask. A re-ask still waiting is answered by it. */
  sent(again: boolean): void
  /**
   * The read sent last came back. `empty`: no snapshot, and someone still wants one. An empty
   * answer to a read that was not the re-ask runs the reader's `ask` once, after `READ_REASK_MS`.
   * Any other answer only clears.
   */
  settled(empty: boolean): void
  /** Drop the waiting re-ask: the reader left, or a cursor or a world change asks first. */
  cancel(): void
}

/** `ask` sends the re-ask, calling `sent(true)`, or nothing if the reader no longer wants it. */
export function createReadReask(ask: () => void, timer: ReaskTimer = realTimer): ReadReask {
  let waiting: (() => void) | null = null
  /** The read out now is the re-ask: its own empty answer asks nothing more. */
  let outIsReask = false
  const cancel = (): void => {
    waiting?.()
    waiting = null
  }
  return {
    sent(again) {
      cancel()
      outIsReask = again
    },
    settled(empty) {
      const wasReask = outIsReask
      outIsReask = false
      cancel()
      if (!empty || wasReask) return
      waiting = timer(READ_REASK_MS, () => {
        waiting = null
        ask()
      })
    },
    cancel
  }
}
