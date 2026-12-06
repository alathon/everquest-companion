// LogReadInline.tsx - the one line a tab draws where its empty text would go, while its module
// has no snapshot (fork #9, phase R3).
//
// A tab used to coalesce a missing snapshot into the empty shape and print "nothing yet, go play"
// while the log had not been read, or its reply had not been served. The rule is SkillsView's: a
// tab prints its own empty text only when its RAW snapshot is non-null. For a null one this file
// draws what the app is waiting on, from the window's one status store, in words main decides
// (`shared/logReadWords.ts emptyOrWaiting`).
//
// THE LINE IS HELD BACK FOR A MOMENT (`inlineDue`), so a healthy launch and a rebuild of the same
// log, which leave a module without a snapshot for an instant, draw nothing new.

import type { JSX, ReactNode } from 'react'
import { Alert, Typography } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { tabLineText, type TabLine } from '../../../shared/logReadWords'
import { useLogReadReport } from '../lib/logReadReportHud'
import { useStillReadingOf, useTabLineOf } from '../lib/useTabLine'

/**
 * What a tab draws where its empty text goes: its own words (`empty`) when `served`, the status
 * line (`waiting`) when its module has had no snapshot for a moment, or nothing yet (null).
 * The rule is `lib/useTabLine.ts`; this hands it the window's status.
 */
export function useTabLine(module: string, served: boolean): TabLine | null {
  return useTabLineOf(useLogReadReport(), module, served)
}

export interface LogReadInlineProps {
  /** The module the tab's list is read from. */
  readonly module: string
  /** Is that module's raw snapshot non-null? */
  readonly served: boolean
  /** The tab's own empty text, drawn only when its module is served. */
  readonly children?: ReactNode
  /** The spacing the tab's own empty text has, for the line drawn in its place: one style object
   *  (no array or theme function), so it merges under the line's own colour. */
  readonly sx?: Exclude<SxProps<Theme>, readonly unknown[] | ((theme: Theme) => unknown)>
}

export function LogReadInline({ module, served, children, sx }: LogReadInlineProps): JSX.Element | null {
  const line = useTabLine(module, served)
  if (line === null) return null
  if (line.kind === 'empty') return <>{children}</>
  return (
    <Typography variant="body2" data-testid="log-read-inline" sx={{ color: 'text.secondary', ...sx }}>
      {tabLineText(line)}
    </Typography>
  )
}

// ── the note above a screen of log evidence (2026-12-05) ───────────────────────────────────────
//
// Owner: after a relaunch the Quests graph's log-ticked steps sat unticked while the engine read the
// log, then filled in: "there was ZERO indication something was loading still". A screen that DRAWS
// its content while the log is read (quest steps unticked, standings from the dump alone) gets this
// note above it, so what it shows does not read as final. A tab whose list is simply empty keeps
// `LogReadInline` in the list's place instead: one line per screen, never both.

/** The note's words for this window's status and the screen's own replies (`useStillReadingOf`). */
export function useStillReading(served: boolean): string | null {
  return useStillReadingOf(useLogReadReport(), served)
}

export interface LogStillReadingNoteProps {
  /** Every log reply the screen draws from has come (raw snapshots non-null). Absent: the screen
   *  cannot tell, and is told only while the log is read. */
  readonly served?: boolean
  readonly sx?: Exclude<SxProps<Theme>, readonly unknown[] | ((theme: Theme) => unknown)>
}

export function LogStillReadingNote({ served = true, sx }: LogStillReadingNoteProps): JSX.Element | null {
  const line = useStillReading(served)
  if (line === null) return null
  return (
    <Alert severity="info" role="status" data-testid="log-still-reading" sx={{ mb: 1.5, ...sx }}>
      {line}
    </Alert>
  )
}
