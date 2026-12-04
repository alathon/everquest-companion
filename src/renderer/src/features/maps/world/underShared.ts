// maps/world/underShared.ts — what the four underlay styles share: the hand coastlines as path data
// (seeded wobble, Catmull-Rom smoothed), the poster-space window every underlay raster covers, the
// seeded noise the textures use, and the terrain sites (each drawn zone's ground at its poster spot).

import type { Pt, Terrain } from '@shared/worldMap/data'
import { worldLand } from '@shared/worldMap/scene'
import { hash2 } from '@shared/worldMap/layout'

/** The poster-space rectangle every underlay raster covers. */
export const WIN = { x: 20, y: 60, w: 1420, h: 1080 } as const

const f1 = (v: number): string => v.toFixed(1)

/** A closed outline with a small seeded wobble per side, smoothed into cubic curves: a hand-drawn coast. */
export function coastPath(pts: readonly Pt[], seed: number): string {
  const q: [number, number][] = []
  pts.forEach((p, i) => {
    const n = pts[(i + 1) % pts.length]
    q.push([p[0], p[1]])
    const mx = (p[0] + n[0]) / 2
    const my = (p[1] + n[1]) / 2
    const dx = n[0] - p[0]
    const dy = n[1] - p[1]
    const L = Math.hypot(dx, dy) || 1
    const w = (hash2(i + seed * 97, seed) - 0.5) * Math.min(14, L * 0.22)
    q.push([mx - (dy / L) * w, my + (dx / L) * w])
  })
  let d = `M${f1(q[0][0])} ${f1(q[0][1])}`
  for (let i = 0; i < q.length; i++) {
    const p0 = q[(i - 1 + q.length) % q.length]
    const p1 = q[i]
    const p2 = q[(i + 1) % q.length]
    const p3 = q[(i + 2) % q.length]
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`
  }
  return d + 'Z'
}

export const ellPath = (c: Pt, r: Pt): string => `M${c[0] - r[0]} ${c[1]}a${r[0]} ${r[1]} 0 1 0 ${2 * r[0]} 0a${r[0]} ${r[1]} 0 1 0 ${-2 * r[0]} 0Z`

/** A lake's outline: an eight-point wobbly ellipse. */
function lakePath(c: Pt, r: Pt): string {
  const [x, y] = c
  const [a, b] = r
  const pts: Pt[] = [[x - a, y], [x - a * 0.6, y - b * 0.85], [x, y - b], [x + a * 0.7, y - b * 0.8], [x + a, y], [x + a * 0.6, y + b * 0.85], [x, y + b], [x - a * 0.7, y + b * 0.8]]
  return coastPath(pts, 7 + Math.round(x))
}

const SEED: Readonly<Record<string, number>> = { antonica: 1, odus: 2, faydwer: 3, kunark: 4 }

export interface LandParts {
  /** each continent's coast, then each isle */
  coasts: string[]
  /** every coast and isle as one path */
  land: string
  lakes: string[]
  /** each continent's coast with its Kunark flag (Dark and Parchment tint Kunark apart) */
  continents: { d: string; kunark: boolean }[]
  isles: { d: string; kunark: boolean }[]
}

/** The land as path data; Kunark's only when Kunark is in. */
export function landParts(kunark: boolean): LandParts {
  const land = worldLand(kunark)
  // the seed is the outline's place in the full table, so a coast keeps its wobble whatever the era
  const continents = land.continents.map((l) => ({ d: coastPath(l.pts, SEED[l.name] ?? 1), kunark: l.kunark === true }))
  const isles = land.isles.map((e) => ({ d: ellPath(e.c, e.r), kunark: e.kunark === true }))
  const lakes = land.lakes.map((l) => lakePath(l.c, l.r))
  const coasts = [...continents.map((c) => c.d), ...isles.map((e) => e.d)]
  return { coasts, land: coasts.join(''), lakes, continents, isles }
}

export function vnoise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = x - i
  const fy = y - j
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash2(i, j)
  const b = hash2(i + 1, j)
  const c = hash2(i, j + 1)
  const d = hash2(i + 1, j + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

export const fbm = (x: number, y: number): number => (vnoise(x, y) * 0.5 + vnoise(x * 2.03 + 5, y * 2.03 + 5) * 0.25 + vnoise(x * 4.1 + 11, y * 4.1 + 11) * 0.125) / 0.875

/** A zone's ground at its poster spot. */
export interface Site {
  x: number
  y: number
  t: Terrain
}

/** Sites bucketed on a grid: the ones near (x, y) within `rad` cells. */
export function siteGrid(sites: readonly Site[], cell: number): (x: number, y: number, rad: number) => Site[] {
  const g = new Map<string, Site[]>()
  for (const st of sites) {
    const k = `${String(Math.floor(st.x / cell))},${String(Math.floor(st.y / cell))}`
    g.set(k, [...(g.get(k) ?? []), st])
  }
  const memo = new Map<string, Site[]>()
  return (x, y, rad) => {
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    const mk = `${String(cx)},${String(cy)},${String(rad)}`
    const hit = memo.get(mk)
    if (hit !== undefined) return hit
    const out: Site[] = []
    for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) out.push(...(g.get(`${String(cx + i)},${String(cy + j)}`) ?? []))
    memo.set(mk, out)
    return out
  }
}

export function nearestSite(near: (x: number, y: number, r: number) => Site[], x: number, y: number): Site | null {
  let best: Site | null = null
  let bd = Infinity
  for (const r of [1, 2, 4]) {
    for (const st of near(x, y, r)) {
      const d = (st.x - x) ** 2 + (st.y - y) ** 2
      if (d < bd) {
        bd = d
        best = st
      }
    }
    if (best !== null) break
  }
  return best
}

/** A canvas's 2d context (a canvas always has one; the throw keeps the type honest). */
export function ctx2d(canvas: HTMLCanvasElement, opts?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const c = canvas.getContext('2d', opts)
  if (c === null) throw new Error('no 2d canvas')
  return c
}

/** A canvas drawing in poster space at `sc` pixels per poster unit, covering WIN. */
export function posterCanvas(sc: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(WIN.w * sc))
  canvas.height = Math.max(1, Math.round(WIN.h * sc))
  const ctx = ctx2d(canvas)
  ctx.setTransform(sc, 0, 0, sc, -WIN.x * sc, -WIN.y * sc)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  return { canvas, ctx }
}

/** A seeded generator in [0, 1). */
export function seeded(seed: number): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
