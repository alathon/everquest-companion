// lib/useTabLine.ts - what a tab draws where its empty text goes, as a hook (fork #9, phase R3),
// and the note a screen of log evidence draws above what it shows while the log is read (2026-12-05).
//
// The core of `components/LogReadInline.tsx`'s `useTabLine` and `useStillReading`, with the status
// handed in: the window's status store needs `useSyncExternalStore` and the component needs MUI,
// and `tests/tabLine.test.mts` / `tests/logStillReading.test.mts` run these with neither. The
// shared imports are RELATIVE for those suites.

import { useState } from 'react'
import type { LogReadReport } from '../../../shared/logReadReport'
import {
  LOG_FILL_DEADLINE_MS,
  LOG_READ_INLINE_AFTER_MS,
  emptyOrWaiting,
  inlineDue,
  logReadUnderWay,
  stillReadingLine,
  type TabLine
} from '../../../shared/logReadWords'
import { useHeldFor } from './useHeldFor'

const EMPTY: TabLine = { kind: 'empty' }

/**
 * What a tab draws where its empty text goes: its own words (`empty`) when `served`, the status
 * line (`waiting`) when its module has had no snapshot for a moment, or nothing yet (null).
 * NEVER `empty` for a module that was not served: that is the whole rule.
 */
export function useTabLineOf(report: LogReadReport | null, module: string, served: boolean): TabLine | null {
  const waited = useHeldFor(!served, LOG_READ_INLINE_AFTER_MS)
  // Before this window's first status the tab can only say what it knows itself.
  if (report === null) return served ? EMPTY : null
  const line = emptyOrWaiting(!served, report, module)
  if (line.kind === 'empty') return line
  return inlineDue(report, waited ? LOG_READ_INLINE_AFTER_MS : 0) ? line : null
}

/**
 * The note above a screen of log evidence (quest ticks, standings) while its numbers are not in,
 * or null: the rule is `shared/logReadWords.ts stillReadingLine`; this times it with the screen's
 * own clock. `served`: every log reply the screen draws from has come (a screen that cannot tell
 * passes true, and is told only while the log is read).
 */
export function useStillReadingOf(report: LogReadReport | null, served: boolean): string | null {
  const underWay = logReadUnderWay(report)
  // The two waits are timed from when each began: going live starts the second one afresh.
  const gap = !served && report?.wait === 'ok'
  const underHeld = useHeldFor(underWay, LOG_READ_INLINE_AFTER_MS)
  const gapDue = useHeldFor(gap, LOG_READ_INLINE_AFTER_MS)
  const gapLate = useHeldFor(gap, LOG_FILL_DEADLINE_MS)
  // CARRIED ACROSS GO-LIVE: the note was up while the log was read, so it stays while the go-live
  // reads go out instead of blinking off for the inline hold and back on. Kept as state from the
  // render before (React's "information from previous renders"); a reply, or anything but the
  // read landing, ends it.
  const [carried, setCarried] = useState(false)
  const upWhileReading = underWay && (underHeld || report?.show === true)
  const keep = upWhileReading || (carried && gap)
  if (keep !== carried) setCarried(keep)
  const liveGapMs = gapLate ? LOG_FILL_DEADLINE_MS : gapDue ? LOG_READ_INLINE_AFTER_MS : 0
  return stillReadingLine(report, served, {
    underWayMs: underHeld ? LOG_READ_INLINE_AFTER_MS : 0,
    liveGapMs,
    carried: carried && gap
  })
}
