// quests/QuestMarkIcons.tsx — the faction and danger mark icons (plan D20), as small standalone SVG
// components with no MUI and no theme: the graph node, the list row, the panel, the legend and the
// quest overlay (D30) draw the same shapes. Each mark differs in SHAPE as well as colour, so a colour-
// blind player reads it too: needs a diamond (filled met, ! not met, ? unknown), lowers a solid
// downward triangle, raises a hollow upward triangle, danger an octagon with !, a quiet note a small
// hollow circle with i (round, so it never reads as the danger octagon).

import type { JSX } from 'react'
import type { QuestNeedState } from '@shared/quests/questMarks'

export type QuestMarkIconKind = 'needs' | 'hurts' | 'helps' | 'danger' | 'note'

export interface QuestMarkIconProps {
  kind: QuestMarkIconKind
  color: string
  /** px, square (default 12) */
  size?: number
  /** needs only: met (filled), unmet (!), unknown (?) */
  need?: QuestNeedState
  /** the hover and the accessible name; without it the icon is decoration (aria-hidden) */
  title?: string
}

const INK = '#101217'
const OCTAGON = '3.5,0.5 8.5,0.5 11.5,3.5 11.5,8.5 8.5,11.5 3.5,11.5 0.5,8.5 0.5,3.5'
const DIAMOND = '6,0.6 11.4,6 6,11.4 0.6,6'

function Glyph({ text, fill }: { text: string; fill: string }): JSX.Element {
  return (
    <text x="6" y="9.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fontFamily="Arial, sans-serif" fill={fill}>
      {text}
    </text>
  )
}

function Shape({ kind, color, need }: Pick<QuestMarkIconProps, 'kind' | 'color' | 'need'>): JSX.Element {
  switch (kind) {
    case 'hurts':
      return <polygon points="0.8,1.8 11.2,1.8 6,11.2" fill={color} />
    case 'helps':
      return <polygon points="6,1.6 10.8,10.4 1.2,10.4" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    case 'note':
      return (
        <>
          <circle cx="6" cy="6" r="5" fill="none" stroke={color} strokeWidth="1.2" />
          <text x="6" y="9" textAnchor="middle" fontSize="7.5" fontWeight="700" fontFamily="Georgia, serif" fill={color}>
            i
          </text>
        </>
      )
    case 'danger':
      return (
        <>
          <polygon points={OCTAGON} fill={color} />
          <Glyph text="!" fill={INK} />
        </>
      )
    default:
      return need === 'met' ? (
        <polygon points={DIAMOND} fill={color} />
      ) : (
        <>
          <polygon points={DIAMOND} fill="none" stroke={color} strokeWidth="1.4" />
          <Glyph text={need === 'unmet' ? '!' : '?'} fill={color} />
        </>
      )
  }
}

export function QuestMarkIcon({ kind, color, size = 12, need, title }: QuestMarkIconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      role={title === undefined ? undefined : 'img'}
      aria-hidden={title === undefined ? true : undefined}
      aria-label={title}
      data-mark={kind}
      data-need={need}
      style={{ display: 'inline-block', flex: 'none', verticalAlign: '-1px' }}
    >
      {title !== undefined && <title>{title}</title>}
      <Shape kind={kind} color={color} need={need} />
    </svg>
  )
}

export interface QuestMarkChipProps extends QuestMarkIconProps {
  /** the words beside the icon (a list row, the panel); omitted on a node */
  text?: string
  /** a count after the icon when a step carries several of one mark */
  count?: number
  /** the words' size in px (default 11) */
  fontSize?: number
  /** a loss on a faction the player ignores (plan D32): drawn dimmed */
  quiet?: boolean
}

/** An icon with its words (or its count), coloured, in one inline run. */
export function QuestMarkChip({ text, count, fontSize = 11, quiet = false, ...icon }: QuestMarkChipProps): JSX.Element {
  return (
    <span data-testid="quest-mark" data-mark={icon.kind} data-quiet={quiet ? 'true' : undefined} title={icon.title} style={{ opacity: quiet ? 0.45 : 1, display: 'inline-flex', alignItems: 'center', gap: 3, color: icon.color, whiteSpace: text === undefined ? 'nowrap' : 'normal', fontSize, lineHeight: `${String(fontSize + 3)}px` }}>
      <QuestMarkIcon {...icon} title={undefined} />
      {count !== undefined && count > 1 && <span>{count}</span>}
      {text !== undefined && <span>{text}</span>}
    </span>
  )
}
