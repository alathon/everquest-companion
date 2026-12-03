// questOverlayStatus — the Quests overlay's Status section (owner, relayed 2026-12-02: "Possibly a
// STATUS section in the Quests overlay showing the last N events (max ~2), which the player can
// enable/disable"). At the foot of the overlay, under the list: the newest two quest item events
// (looted and needed, offered to a merchant, sold or destroyed), newest first, one line each with its
// time, in its alert's colour. A line older than ten minutes leaves, so the section is empty rather
// than stale, and an empty section takes no room. The main window writes the lines
// (shared/quests/questItemLog.ts); this window only reads them. Silent: it never plays anything.
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { EMPTY_QUEST_ITEM_LOG, parseQuestItemLog, QUEST_ITEM_LOG_KEY, questStatusChangeAt, questStatusLines, type QuestItemLogEntry } from '@shared/quests/questItemLog'
import { formatTime } from '../lib/formatDate'
import { useSharedStorage } from './useSharedStorage'

/** The section's lines now, re-read when the list changes and when its oldest line ages out. */
function useStatusLines(): QuestItemLogEntry[] {
  const log = useSharedStorage(QUEST_ITEM_LOG_KEY, parseQuestItemLog, EMPTY_QUEST_ITEM_LOG)
  const [clock, setClock] = useState(() => ({ log, now: Date.now() }))
  // The clock is read again whenever the list changes (a render-phase update, so a fresh line never
  // waits for a timer), and by the one timer below when the oldest shown line is due to leave.
  let now = clock.now
  if (clock.log !== log) {
    now = Date.now()
    setClock({ log, now })
  }
  const lines = useMemo(() => questStatusLines(log, now), [log, now])
  useEffect(() => {
    const at = questStatusChangeAt(lines)
    if (at === null) return
    const id = window.setTimeout(() => {
      setClock((c) => ({ ...c, now: Date.now() }))
    }, Math.max(0, at - Date.now()))
    return () => {
      window.clearTimeout(id)
    }
  }, [lines])
  return lines
}

export function QuestOverlayStatus(): JSX.Element | null {
  const lines = useStatusLines()
  if (lines.length === 0) return null
  return (
    <div data-testid="quest-overlay-status" style={{ flexShrink: 0, borderTop: '1px solid rgba(255,255,255,0.1)', padding: '3px 6px 2px' }}>
      {lines.map((e) => (
        <div key={e.id} data-testid="quest-overlay-status-line" data-signal={e.signal} style={{ display: 'flex', alignItems: 'baseline', gap: 5, fontSize: 10, lineHeight: 1.35, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span aria-hidden style={{ color: e.color, fontWeight: 700, flexShrink: 0 }}>◆</span>
          <span style={{ color: 'rgba(255,255,255,0.45)', fontVariantNumeric: 'tabular-nums', flexShrink: 0, fontSize: 9.5 }}>{formatTime(e.ts, { hour: '2-digit', minute: '2-digit' })}</span>
          <span style={{ color: e.color, overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{e.line}</span>
        </div>
      ))}
    </div>
  )
}
