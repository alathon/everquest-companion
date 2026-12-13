// OverlaySegments — the overlays' row of switches under the title bar: one bordered pill per group,
// each section a pressed-or-not button in the window's own accent. Drawn first for the Quests
// overlay (Next | Closest zone, Ready, Focus, Status, This zone); the damage meter's
// Fight | Active | Both is the second user (owner, 2026-12-13: "i expected buttons like on our other
// overlays like the quest overlay"), so the look is one piece here rather than a copy per window.
//
// SHOWN ONLY WHILE THE WINDOW TAKES CLICKS. A locked overlay is click-through below its title bar,
// so a caller draws its tools row only when unlocked, as the Quests overlay always has: a control a
// click-through window cannot deliver is not offered at all.
//
// No hover text (JOS-358, tests/overlayTooltipPolicy.test.mts): every button names itself with an
// aria-label. MUI-FREE, plain React and inline styles, like every file in this bundle.

import type { CSSProperties, JSX, ReactNode } from 'react'

const EDGE = 'rgba(255,255,255,0.18)'
const DIM = 'rgba(255,255,255,0.5)'

/** The window's accent for a pressed section: its text colour and its wash. */
export interface SegmentAccent {
  color: string
  bg: string
}

/** The row under the title bar. `noDrag` keeps a press on a button from starting a window drag. */
export function ToolsRow({ noDrag, testId, children }: { noDrag: CSSProperties; testId?: string; children: ReactNode }): JSX.Element {
  return (
    <div
      data-testid={testId}
      style={{ ...noDrag, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, padding: '3px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}
    >
      {children}
    </div>
  )
}

/** One pill: the sections inside it share a border and read as one switch. */
export function SegmentGroup({ testId, label, children }: { testId?: string; label?: string; children: ReactNode }): JSX.Element {
  return (
    <span data-testid={testId} role={label ? 'group' : undefined} aria-label={label} style={{ display: 'flex', border: `1px solid ${EDGE}`, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
      {children}
    </span>
  )
}

/**
 * One section of a pill. `divided` draws the line on its left (every section but a pill's first).
 * `disabled` greys it and takes no click (the Quests overlay's This zone, before the zone is known).
 */
export function Segment({
  on,
  testid,
  aria,
  accent,
  onClick,
  divided = false,
  disabled = false,
  children
}: {
  on: boolean
  testid: string
  aria: string
  accent: SegmentAccent
  onClick: () => void
  divided?: boolean
  disabled?: boolean
  children: ReactNode
}): JSX.Element {
  const lit = on && !disabled
  return (
    <button
      type="button"
      data-testid={testid}
      aria-pressed={lit}
      aria-label={aria}
      disabled={disabled}
      onClick={onClick}
      style={{
        font: 'inherit',
        fontSize: 10,
        padding: '2px 7px',
        border: 'none',
        borderLeft: divided ? `1px solid ${EDGE}` : 'none',
        cursor: disabled ? 'default' : 'pointer',
        whiteSpace: 'nowrap',
        color: lit ? accent.color : DIM,
        opacity: disabled ? 0.5 : 1,
        background: lit ? accent.bg : 'transparent'
      }}
    >
      {children}
    </button>
  )
}
