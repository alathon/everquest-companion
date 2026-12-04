// maps/world/worldLabels.ts — where the zone names go on the World map: every bubble and dot is reserved
// first, then each bubble's name and count line (below it if there is room, else above, right, left, with
// a thin leader when moved off), then the names of the dots that are lit (on the route, hovered, selected,
// where you are) or shown at a close zoom. Screen geometry only; world units at zoom `k`.

import type { Placed } from '@shared/worldMap/layout'
import type { BigLabel, MinorLabel } from '@shared/worldMap/scene'

export interface LabelText {
  key: string
  x: number
  y: number
  text: string
  size: number
  tone: 'ink' | 'ready' | 'dim' | 'lit' | 'minor'
  bold: boolean
  hot: boolean
}

export interface Leader {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
}

export type Box = readonly [number, number, number, number]

const overlaps = (b: Box, o: Box): boolean => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]

function overlapArea(b: Box, boxes: readonly Box[]): number {
  let t = 0
  for (const o of boxes) t += Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1]))
  return t
}

function leaderTo(p: Placed, c: readonly [number, number], w: number, hh: number): Omit<Leader, 'key'> | null {
  const dx = c[0] - p.x
  const dy = c[1] - p.y
  const L = Math.hypot(dx, dy) || 1
  const tb = Math.min(Math.abs(dx) > 0.1 ? w / 2 / Math.abs(dx) : 1e9, Math.abs(dy) > 0.1 ? hh / 2 / Math.abs(dy) : 1e9)
  if (L - (p.r + 3) <= 6) return null
  return { x1: p.x + (dx / L) * (p.r + 3), y1: p.y + (dy / L) * (p.r + 3), x2: c[0] - dx * Math.min(1, tb), y2: c[1] - dy * Math.min(1, tb) }
}

function placeBig(b: BigLabel, p: Placed, fs: number, boxes: Box[]): { texts: LabelText[]; leader: Leader | null } {
  const w = Math.max(b.name.length * fs * 0.56, b.sub.length * fs * 0.5) + 6
  const hh = fs * 2.35
  const g = p.r + 6
  const cands: (readonly [number, number])[] = [
    [p.x, p.y + g + hh / 2], [p.x, p.y - g - hh / 2], [p.x + g + w / 2, p.y], [p.x - g - w / 2, p.y],
    [p.x + g * 0.75 + w / 2, p.y + g * 0.75], [p.x - g * 0.75 - w / 2, p.y + g * 0.75],
    [p.x, p.y + g + hh * 1.5], [p.x, p.y - g - hh * 1.5], [p.x + g + w * 0.75, p.y - hh], [p.x - g - w * 0.75, p.y - hh]
  ]
  const boxOf = (c: readonly [number, number]): Box => [c[0] - w / 2, c[1] - hh / 2, c[0] + w / 2, c[1] + hh / 2]
  let pick = cands.find((c) => !boxes.some((o) => overlaps(boxOf(c), o)))
  pick ??= cands.slice(0, 6).reduce((m, c) => (overlapArea(boxOf(c), boxes) < overlapArea(boxOf(m), boxes) ? c : m), cands[0])
  boxes.push(boxOf(pick))
  const lead = pick === cands[0] ? null : leaderTo(p, pick, w, hh)
  const top = pick[1] - hh / 2
  return {
    leader: lead === null ? null : { key: `l:${b.id}`, ...lead },
    texts: [
      { key: `n:${b.id}`, x: pick[0], y: top + fs * 0.95, text: b.name, size: fs, tone: 'ink', bold: true, hot: b.hot },
      { key: `s:${b.id}`, x: pick[0], y: pick[1] + hh / 2 - fs * 0.3, text: b.sub, size: fs * 0.9, tone: b.ok ? 'ready' : 'dim', bold: false, hot: b.hot }
    ]
  }
}

function placeMinor(m: MinorLabel, p: Placed, fs: number, o: { k: number; boxes: Box[] }): LabelText | null {
  const f = fs * 0.88
  const w = m.name.length * f * 0.56 + 4
  const hh = f * 1.25
  const off = 6 / Math.sqrt(o.k) + f * 0.65
  const cands: (readonly [number, number])[] = [[p.x, p.y - off], [p.x, p.y + off], [p.x + w / 2 + 8, p.y], [p.x - w / 2 - 8, p.y]]
  for (const c of cands) {
    const b: Box = [c[0] - w / 2, c[1] - hh / 2, c[0] + w / 2, c[1] + hh / 2]
    if (!m.hot && o.boxes.some((x) => overlaps(b, x))) continue
    o.boxes.push(b)
    return { key: `m:${m.id}`, x: c[0], y: c[1] + f * 0.36, text: m.name, size: f, tone: m.lit ? 'lit' : 'minor', bold: false, hot: m.hot }
  }
  return null
}

/** Every label's spot, bubbles first then dots, each list in the order given (scene.ts orders them). `fs`
 *  is the zone-name size in world units at zoom `k`. */
export function placeLabels(pos: Readonly<Record<string, Placed>>, inp: { bigs: readonly BigLabel[]; minors: readonly MinorLabel[]; fs: number; k: number; reserved?: readonly Box[] }): { texts: LabelText[]; leaders: Leader[] } {
  // the continent names are reserved first, so a zone's name never prints over one
  const boxes: Box[] = [...(inp.reserved ?? [])]
  const bigIds = new Set(inp.bigs.map((b) => b.id))
  for (const [id, p] of Object.entries(pos)) {
    const rr = bigIds.has(id) ? p.r + 5 : 5
    boxes.push([p.x - rr, p.y - rr, p.x + rr, p.y + rr])
  }
  const texts: LabelText[] = []
  const leaders: Leader[] = []
  for (const b of inp.bigs) {
    const p = pos[b.id]
    if (p === undefined) continue
    const r = placeBig(b, p, inp.fs, boxes)
    texts.push(...r.texts)
    if (r.leader !== null) leaders.push(r.leader)
  }
  for (const m of inp.minors) {
    const p = pos[m.id]
    const t = p === undefined ? null : placeMinor(m, p, inp.fs, { k: inp.k, boxes })
    if (t !== null) texts.push(t)
  }
  return { texts, leaders }
}
