// StatLinePicker — the one-line overlay's checklist, shown under the line while it is unpinned
// (owner, 2026-11-27: "they can just pick/choose the things they want to include"). A tick adds a
// stat to the end of the line, the arrows move it; every change is saved at once, per install, in
// the overlay's own config like its position.

import type { JSX } from 'react'
import {
  STAT_LINE_LABEL,
  moveStatLine,
  statLineIds,
  statLinePickerRows,
  toggleStatLine,
  type StatLineId
} from '@shared/statLine'
import type { OverlayChrome } from './useOverlayChrome'

const DIM = 'rgba(255,255,255,0.55)'

function MoveButton({
  label,
  glyph,
  disabled,
  onClick,
  testId
}: {
  label: string
  glyph: string
  disabled: boolean
  onClick: () => void
  testId: string
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      style={{
        width: 18,
        height: 16,
        padding: 0,
        border: '1px solid rgba(255,255,255,0.14)',
        borderRadius: 3,
        background: 'transparent',
        color: disabled ? 'rgba(255,255,255,0.2)' : DIM,
        fontSize: 9,
        lineHeight: 1,
        cursor: disabled ? 'default' : 'pointer'
      }}
    >
      {glyph}
    </button>
  )
}

export function StatLinePicker({
  stored,
  accent,
  patch,
  noDrag
}: {
  stored: StatLineId[] | undefined
  accent: string
  patch: OverlayChrome['patch']
  noDrag: React.CSSProperties
}): JSX.Element {
  const rows = statLinePickerRows(stored)
  const shown = statLineIds(stored).length
  return (
    <div
      data-testid="stat-line-picker"
      style={{
        ...noDrag,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        padding: '4px 8px',
        // Cut short by the bottom of the screen, the list scrolls (the window grows down only).
        minHeight: 0,
        flexShrink: 1,
        overflowY: 'auto',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        fontSize: 10.5,
        color: 'rgba(255,255,255,0.8)'
      }}
    >
      {rows.map((r, i) => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, flexGrow: 1, minWidth: 0, cursor: 'pointer' }}>
            <input
              type="checkbox"
              data-testid={`stat-line-pick-${r.id}`}
              checked={r.on}
              onChange={() => patch({ lineStats: toggleStatLine(r.id, stored) })}
              style={{ margin: 0, accentColor: accent }}
            />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: r.on ? undefined : DIM }}>
              {STAT_LINE_LABEL[r.id]}
            </span>
          </label>
          {r.on && (
            <>
              <MoveButton
                label={`Move ${STAT_LINE_LABEL[r.id]} earlier`}
                glyph="◀"
                disabled={i === 0}
                onClick={() => patch({ lineStats: moveStatLine(r.id, -1, stored) })}
                testId={`stat-line-earlier-${r.id}`}
              />
              <MoveButton
                label={`Move ${STAT_LINE_LABEL[r.id]} later`}
                glyph="▶"
                disabled={i === shown - 1}
                onClick={() => patch({ lineStats: moveStatLine(r.id, 1, stored) })}
                testId={`stat-line-later-${r.id}`}
              />
            </>
          )}
        </div>
      ))}
    </div>
  )
}
