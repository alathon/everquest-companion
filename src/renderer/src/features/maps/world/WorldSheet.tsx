// maps/world/WorldSheet.tsx — the World map's words on the land and water (continents, seas, lakes) in
// poster space, each style in its own lettering (Painted and Parchment a period serif, Ink a hand), and
// the zone names placed by worldLabels.ts. A sea or lake that is itself a zone is named by its bubble.

import { memo, type JSX } from 'react'
import { worldWords } from '@shared/worldMap/scene'
import type { Sheet } from '@shared/worldMap/layout'
import type { LabelText, Leader } from './worldLabels'
import type { WorldTheme } from './worldTheme'

interface SheetProps {
  sheet: Sheet
  theme: WorldTheme
  kunark: boolean
  /** zones drawn: their own sea or lake is named by the bubble */
  shown: ReadonlySet<string>
}

export const WorldSheetWords = memo(function WorldSheetWords({ sheet, theme: t, kunark, shown }: SheetProps): JSX.Element {
  const halo = { stroke: t.halo, strokeWidth: 3, strokeOpacity: 0.6, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const }
  const ink = t.icons
  const words = worldWords(kunark, shown)
  return (
    <g transform={`translate(${sheet.ox.toFixed(1)},${sheet.oy.toFixed(1)}) scale(${sheet.s.toFixed(4)})`} pointerEvents="none" data-testid="world-sheet-words">
      {words.seas.map((s) => (
        <text key={s.name} x={s.at[0]} y={s.at[1]} textAnchor="middle" fontFamily={t.seaFont} fontStyle={ink ? 'normal' : 'italic'} fontSize={ink ? 17 : 16} fill={t.seaFill} fillOpacity={0.8} style={halo}>
          {ink ? `~ ${s.name} ~` : s.name}
        </text>
      ))}
      {words.lakes.map((l) => (
        <text key={l.name} x={l.c[0]} y={l.c[1] + 4} textAnchor="middle" fontFamily={t.seaFont} fontStyle={ink ? 'normal' : 'italic'} fontSize={l.r[0] > 60 ? 15 : 12} fill={t.seaFill} fillOpacity={0.75} style={halo}>
          {l.name}
        </text>
      ))}
      {words.continents.map((c) => (
        <text key={c.name} x={c.at[0]} y={c.at[1]} textAnchor="middle" fontFamily={t.contFont} fontSize={42} letterSpacing={ink ? 7 : 4} fill={t.contFill} fillOpacity={t.contOp} fontWeight={t.contFont.startsWith('Inter') ? 700 : 400} style={{ ...halo, strokeWidth: t.light ? 5 : 0 }}>
          {c.name.toUpperCase()}
        </text>
      ))}
    </g>
  )
})

const TONE = (t: WorldTheme, tone: LabelText['tone']): string => ({ ink: t.ink, ready: t.ready, dim: t.dim, lit: t.minorLit, minor: t.minorTxt })[tone]

export const WorldZoneWords = memo(function WorldZoneWords({ texts, leaders, theme: t, k, hovering }: { texts: readonly LabelText[]; leaders: readonly Leader[]; theme: WorldTheme; k: number; hovering: boolean }): JSX.Element {
  return (
    <g pointerEvents="none" data-testid="world-labels">
      {leaders.map((l) => (
        <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={t.dim} strokeOpacity={0.7} strokeWidth={1 / k} />
      ))}
      {texts.map((x) => (
        <text
          key={x.key}
          x={x.x.toFixed(1)}
          y={x.y.toFixed(1)}
          textAnchor="middle"
          fontFamily={t.font}
          fontSize={x.size.toFixed(2)}
          fontWeight={x.bold ? 600 : 400}
          fill={TONE(t, x.tone)}
          opacity={hovering && !x.hot ? 0.3 : 1}
          style={{ stroke: t.halo, strokeWidth: 3.5 / k, paintOrder: 'stroke', strokeLinejoin: 'round' }}
        >
          {x.text}
        </text>
      ))}
    </g>
  )
})
