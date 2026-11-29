// zoneLootIcons — the Zone & loot overlay's small row buttons (owner, mockup revision 7): eye, pin,
// map marker, clock and heart, each an 18x16 box with an accessible name and no hover text (the
// overlay rule of 2026-08-16). MUI-free, like every file in this bundle.

import type { JSX } from 'react'

const BOX: React.CSSProperties = {
  flexShrink: 0,
  alignSelf: 'center',
  width: 18,
  height: 16,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  borderRadius: 3,
  cursor: 'pointer',
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'transparent',
  color: 'rgba(255,255,255,0.38)'
}

/** The on-state colours per button (gold for Watch, the accent for Pin, pink for the heart). */
export const ON_TONE = {
  watch: ['#e8b45f', 'rgba(232,180,95,0.55)', 'rgba(232,180,95,0.18)'],
  pin: ['#ef9f76', 'rgba(239,159,118,0.55)', 'rgba(239,159,118,0.2)'],
  wish: ['#ff8fb1', 'rgba(255,143,177,0.55)', 'rgba(255,143,177,0.16)'],
  plain: ['#f2f2f2', 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0.1)']
} as const

const svg = (children: JSX.Element | JSX.Element[]): JSX.Element => (
  <svg viewBox="0 0 16 16" width={11} height={11} aria-hidden="true">
    {children}
  </svg>
)

const EYE_PATH = 'M1.2 8s2.5-4.6 6.8-4.6S14.8 8 14.8 8s-2.5 4.6-6.8 4.6S1.2 8 1.2 8z'

export const ICONS = {
  eye: svg([<path key="o" d={EYE_PATH} fill="none" stroke="currentColor" strokeWidth={1.5} />, <circle key="p" cx={8} cy={8} r={2} fill="currentColor" />]),
  eyeOff: svg([
    <path key="o" d={EYE_PATH} fill="none" stroke="currentColor" strokeWidth={1.5} />,
    <circle key="p" cx={8} cy={8} r={2} fill="currentColor" />,
    <path key="x" d="M2.5 13.5l11-11" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
  ]),
  pin: svg(<path d="M5.5 1.8h5l-.8 4.1 2.3 2.4v1.2H8.6v4.7L8 15l-.6-.8V9.5H4V8.3l2.3-2.4z" fill="currentColor" />),
  loc: svg([
    <path key="m" d="M8 1.5a4.6 4.6 0 0 0-4.6 4.6c0 3.4 4.6 8.4 4.6 8.4s4.6-5 4.6-8.4A4.6 4.6 0 0 0 8 1.5z" fill="currentColor" />,
    <circle key="c" cx={8} cy={6.1} r={1.7} fill="#0e1115" />
  ]),
  clock: svg([
    <circle key="c" cx={8} cy={8} r={6.2} fill="none" stroke="currentColor" strokeWidth={1.6} />,
    <path key="h" d="M8 4.4V8l2.6 1.6" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
  ]),
  heart: svg(<path d="M8 13.8S1.8 10 1.8 5.9A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 6.2 1.5C14.2 10 8 13.8 8 13.8z" fill="currentColor" />)
}

/** One row button. `on` draws the pressed state; `act` names it for a test. */
export function RowIcon({
  label,
  on,
  tone,
  act,
  onClick,
  children
}: {
  label: string
  on?: boolean
  tone: keyof typeof ON_TONE
  act: string
  onClick: () => void
  children: JSX.Element
}): JSX.Element {
  const [color, border, bg] = ON_TONE[tone]
  return (
    <button
      type="button"
      data-act={act}
      aria-label={label}
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      style={on === true ? { ...BOX, color, borderColor: border, background: bg } : BOX}
    >
      {children}
    </button>
  )
}

/** The empty slot a mob with no spawn spot keeps, so the icons still line up. */
export function IconSlot(): JSX.Element {
  return <span aria-hidden="true" style={{ ...BOX, visibility: 'hidden', cursor: 'default' }} />
}
