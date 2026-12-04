// maps/world/WorldLines.tsx — the zone links and the route, in the SVG layer (owner, 2026-12-03: "on
// painted, the lines blend into the route now"). Links are secondary: thin, see-through, a faint casing;
// a dock or a portal is dashed short. The route is primary: a dark casing, a glow, its own colour and type,
// a moving dash when the type is "Moving dash". Colours, glow, width and type are the player's
// (linePrefs.ts), per style; nothing here touches the canvas underlay, so a change applies live.

import { memo, type JSX } from 'react'
import { lineDash, lineGlow, type LineStyle } from '@shared/worldMap/linePrefs'
import type { Placed } from '@shared/worldMap/layout'
import type { WorldLink } from '@shared/worldMap/net'
import type { RouteStop } from '@shared/worldMap/route'
import type { WorldTheme } from './worldTheme'

interface LinksProps {
  links: readonly WorldLink[]
  pos: Readonly<Record<string, Placed>>
  k: number
  line: LineStyle
  theme: WorldTheme
  /** the hovered zone: its own links stand out, the rest fade */
  hover: string | null
}

const f = (v: number): string => v.toFixed(1)

function linkDash(kind: WorldLink['kind'], line: LineStyle, w: number): string | undefined {
  if (kind === 'w') return lineDash(line.type === 'flow' ? 'dashed' : line.type, w)
  // a dock or a portal: short dashes, or dots when walks are already dashed
  return lineDash(line.type === 'solid' ? 'dashed' : 'dotted', w * 0.7)
}

export const WorldLinks = memo(function WorldLinks({ links, pos, k, line, theme, hover }: LinksProps): JSX.Element {
  const sk = Math.sqrt(k)
  const w = line.width / sk
  const glow = lineGlow(line)
  return (
    <g data-testid="world-links">
      {links.map((l) => {
        const p = pos[l.a]
        const q = pos[l.b]
        if (p === undefined || q === undefined) return null
        const hot = hover !== null && (l.a === hover || l.b === hover)
        const op = hover === null ? theme.linkOp : hot ? 1 : theme.linkOp * 0.35
        const ww = hot ? w * 1.6 : w
        const xy = { x1: f(p.x), y1: f(p.y), x2: f(q.x), y2: f(q.y) }
        return (
          <g key={`${l.a}|${l.b}`} className="world-link" data-kind={l.kind}>
            <line {...xy} stroke={theme.linkCase} strokeOpacity={theme.linkCaseOp} strokeWidth={ww + 2.2 / sk} strokeLinecap="round" />
            {glow !== null && <line {...xy} stroke={line.color} strokeOpacity={glow.opacity * op} strokeWidth={glow.width / sk} strokeLinecap="round" />}
            <line {...xy} stroke={line.color} strokeOpacity={op} strokeWidth={ww} strokeDasharray={linkDash(l.kind, line, ww)} strokeLinecap="round" />
          </g>
        )
      })}
    </g>
  )
})

/** The route's polyline: every zone walked through, the stops included, in order. */
export function routePoints(stops: readonly RouteStop[], pos: Readonly<Record<string, Placed>>): string {
  const ids: string[] = []
  for (const s of stops) for (const [j, z] of (s.via ?? [s.zone]).entries()) if (j > 0 || ids.length === 0) ids.push(z)
  return ids
    .filter((z) => pos[z] !== undefined)
    .map((z, j) => `${j === 0 ? 'M' : 'L'}${f(pos[z].x)} ${f(pos[z].y)}`)
    .join('')
}

interface RouteProps {
  d: string
  k: number
  line: LineStyle
  theme: WorldTheme
  dim: boolean
}

export const WorldRoute = memo(function WorldRoute({ d, k, line, theme, dim }: RouteProps): JSX.Element | null {
  if (d === '') return null
  const sk = Math.sqrt(k)
  const w = line.width / sk
  const glow = lineGlow(line)
  const flow = line.type === 'flow'
  // the moving dash: one dash per period; the animation moves it four periods per loop, so it never jumps
  const on = Math.max(0.6, w * 0.5)
  const period = on + w * 3.4
  const dash = flow ? undefined : lineDash(line.type, w)
  const common = { d, fill: 'none', strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  return (
    <g data-testid="world-route" opacity={dim ? 0.35 : 1}>
      <path {...common} stroke={theme.routeCase} strokeOpacity={theme.routeCaseOp} strokeWidth={w + 3.4 / sk} />
      {glow !== null && <path {...common} stroke={line.color} strokeOpacity={glow.opacity} strokeWidth={glow.width / sk} style={{ filter: `blur(${f(1.5 / sk)}px)` }} />}
      <path {...common} stroke={line.color} strokeWidth={w} strokeDasharray={dash} />
      {flow && <path {...common} stroke="#fffaf0" strokeOpacity={0.85} strokeWidth={w * 0.6} strokeDasharray={`${f(on)} ${f(period - on)}`} className="world-route-flow" style={{ ['--flow' as string]: `${f(period)}px` }} data-testid="world-route-flow" />}
    </g>
  )
})
