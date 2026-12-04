// shared/worldMap/layout.ts — where each zone's bubble sits on screen (plan 2026-12-03-quest-map.md). Pure.
//
// Every zone has a home on the poster sheet (data.ts: POSTER, AREA, OFFSHORE, else BESIDE the zone you
// walk in from, siblings spread round their parent). Bubbles then push apart only as far as their
// labels need: poster and area spots are held hard, the rest lightly. Seeded, so a layout is the same
// every time for the same zones and counts.

import { AREA, BESIDE, OFFSHORE, POSTER, REGIONS, SHEET, SHEET_NO_KUNARK, TERRAIN_BY_NAME, TERRAIN_HAND, DUNGEONS, PLANES, WATER, type Pt, type Terrain } from './data'
import type { WorldHop } from './net'

/** A small integer hash in [0, 1]: the seeded wobble the drawings share. */
export function hash2(i: number, j: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function fixedHome(id: string): Pt | undefined {
  return POSTER[id] ?? AREA[id] ?? OFFSHORE[id]
}

/** One BESIDE pass: zones whose neighbours are all placed now, around them. */
function besidePass(ids: readonly string[], homes: Map<string, Pt>): boolean {
  const add = new Map<string, readonly string[]>()
  for (const id of ids) {
    if (homes.has(id)) continue
    const nb = (BESIDE[id] ?? []).filter((v) => homes.has(v))
    if (nb.length > 0) add.set(id, nb)
  }
  if (add.size === 0) return false
  const kids = new Map<string, string[]>()
  for (const [id, nb] of add) kids.set(nb[0], [...(kids.get(nb[0]) ?? []), id])
  for (const [id, nb] of add) {
    if (nb.length > 1) {
      const cx = nb.reduce((t, v) => t + (homes.get(v)?.[0] ?? 0), 0) / nb.length
      const cy = nb.reduce((t, v) => t + (homes.get(v)?.[1] ?? 0), 0) / nb.length
      homes.set(id, [cx + 6, cy + 6])
      continue
    }
    const par = nb[0]
    const sib = kids.get(par) ?? [id]
    const base = hash2(par.length * 31 + par.charCodeAt(0), par.charCodeAt(par.length - 1)) * 2 * Math.PI
    const a = base + (sib.indexOf(id) * 2 * Math.PI) / sib.length
    const p = homes.get(par) ?? [0, 0]
    homes.set(id, [p[0] + Math.cos(a) * 30, p[1] + Math.sin(a) * 30])
  }
  return true
}

/** Every zone's home in poster space; a zone no table places sits mid-sheet (the data test forbids it). */
export function worldHomes(ids: readonly string[]): Map<string, Pt> {
  const homes = new Map<string, Pt>()
  for (const id of ids) {
    const h = fixedHome(id)
    if (h !== undefined) homes.set(id, h)
  }
  for (let pass = 0; pass < 24 && besidePass(ids, homes); pass++);
  for (const id of ids) if (!homes.has(id)) homes.set(id, [700, 600])
  return homes
}

/** Poster space to screen: scale and offset. */
export interface Sheet {
  s: number
  ox: number
  oy: number
}

export function sheetFor(w: number, h: number, kunark = true): Sheet {
  const sh = kunark ? SHEET : SHEET_NO_KUNARK
  const s = Math.min((w - 16) / sh.w, (h - 16) / sh.h)
  return { s, ox: (w - sh.w * s) / 2 - sh.x * s, oy: (h - sh.h * s) / 2 - sh.y * s }
}

export interface Placed {
  x: number
  y: number
  r: number
  /** half the box the bubble and its label claim */
  hw: number
}

export interface LayoutInput {
  ids: readonly string[]
  /** open steps (or another count) per zone; 0 draws a dot */
  count: (id: string) => number
  w: number
  h: number
  /** bubble size factor for the style (Ink draws smaller, ink-rimmed bubbles) */
  scale?: number
  /** Kunark is in: the sheet runs south to its coast */
  kunark?: boolean
}

export interface WorldLayout {
  sheet: Sheet
  kunark: boolean
  pos: Record<string, Placed>
  homes: ReadonlyMap<string, Pt>
  /** the bubble scale the layout used (labels and badges size from it) */
  rs: number
}

/** A bubble's radius for `n` steps. */
export function bubbleRadius(n: number, rs: number): number {
  return n > 0 ? (11 + 7 * Math.sqrt(n)) * rs : 4.5
}

interface Body extends Placed {
  hx: number
  hy: number
  fixed: boolean
}

function separate(p: Body, q: Body): void {
  const ox = Math.min(p.x + p.hw, q.x + q.hw) - Math.max(p.x - p.hw, q.x - q.hw)
  if (ox <= 0) return
  const oy = Math.min(p.y + p.hw, q.y + q.hw) - Math.max(p.y - p.hw, q.y - q.hw)
  if (oy <= 0) return
  const wp = p.fixed ? 1 : 3
  const wq = q.fixed ? 1 : 3
  const fp = wp / (wp + wq)
  const fq = wq / (wp + wq)
  if (ox < oy) {
    const d = (p.x < q.x ? -1 : 1) * ox
    p.x += d * fp
    q.x -= d * fq
  } else {
    const d = (p.y < q.y ? -1 : 1) * oy
    p.y += d * fp
    q.y -= d * fq
  }
}

export function layoutWorld(inp: LayoutInput): WorldLayout {
  const sheet = sheetFor(inp.w, inp.h, inp.kunark ?? true)
  const rs = Math.max(0.42, Math.min(0.72, sheet.s * 1.02)) * (inp.scale ?? 1)
  const homes = worldHomes(inp.ids)
  const bodies: Body[] = inp.ids.map((id) => {
    const home = homes.get(id) ?? [700, 600]
    const n = inp.count(id)
    const r = bubbleRadius(n, rs)
    const hx = sheet.ox + home[0] * sheet.s
    const hy = sheet.oy + home[1] * sheet.s
    return { x: hx, y: hy, hx, hy, r, hw: n > 0 ? r + 4 : 6, fixed: fixedHome(id) !== undefined }
  })
  const N = 260
  for (let it = 0; it < N + 70; it++) {
    if (it < N) {
      for (const p of bodies) {
        const k = p.fixed ? 0.35 : 0.12
        p.x += (p.hx - p.x) * k
        p.y += (p.hy - p.y) * k
      }
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) separate(bodies[i], bodies[j])
  }
  const pos: Record<string, Placed> = {}
  inp.ids.forEach((id, i) => {
    const b = bodies[i]
    pos[id] = { x: b.x, y: b.y, r: b.r, hw: b.hw }
  })
  return { sheet, kunark: inp.kunark ?? true, pos, homes, rs }
}

export interface View {
  k: number
  x: number
  y: number
}

/** The view that shows every bubble and the sheet's land. */
export function fitWorld(w: number, h: number, l: WorldLayout): View {
  let x0 = l.sheet.ox + 50 * l.sheet.s
  let x1 = l.sheet.ox + 1400 * l.sheet.s
  let y0 = l.sheet.oy + 75 * l.sheet.s
  let y1 = l.sheet.oy + (l.kunark ? 1080 : 720) * l.sheet.s
  for (const p of Object.values(l.pos)) {
    x0 = Math.min(x0, p.x - p.hw)
    x1 = Math.max(x1, p.x + p.hw)
    y0 = Math.min(y0, p.y - p.hw - 18)
    y1 = Math.max(y1, p.y + p.hw)
  }
  const k = Math.min(1.15, (w - 24) / (x1 - x0), (h - 24) / (y1 - y0))
  return { k, x: (w - (x1 + x0) * k) / 2, y: (h - (y1 + y0) * k) / 2 }
}

/** Zoom by `f` about a screen point, clamped. */
export function zoomView(v: View, f: number, cx: number, cy: number): View {
  const k = Math.max(0.3, Math.min(6, v.k * f))
  const r = k / v.k
  return { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }
}

/** Each zone's region index (REGIONS): a flood over walk links from the seeds; the rest by continent. */
export function worldRegions(ids: readonly string[], adj: ReadonlyMap<string, readonly WorldHop[]>, kunark: (id: string) => boolean): Map<string, number> {
  const known = new Set(ids)
  const out = new Map<string, number>()
  const q: string[] = []
  REGIONS.forEach((r, i) => {
    for (const s of r.seeds) {
      if (!known.has(s)) continue
      out.set(s, i)
      q.push(s)
    }
  })
  for (const u of q) {
    for (const hop of adj.get(u) ?? []) {
      if (hop.kind !== 'w' || out.has(hop.to) || !known.has(hop.to)) continue
      out.set(hop.to, out.get(u) ?? 3)
      q.push(hop.to)
    }
  }
  for (const id of ids) if (!out.has(id)) out.set(id, kunark(id) ? 6 : 3)
  return out
}

/** A zone's ground: the hand table, else its name, else plains; water, planes and dungeons have none. */
export function terrainOf(id: string, name: string): Terrain | null {
  const hand = TERRAIN_HAND[id]
  if (hand !== undefined) return hand
  if (WATER.has(id) || PLANES.has(id) || DUNGEONS.has(id)) return null
  for (const [re, t] of TERRAIN_BY_NAME) if (re.test(name)) return t
  return 'plains'
}

export type ZoneMark = 'plane' | 'city' | 'dungeon' | 'water' | null

/** How a dot (a zone with nothing counted) is drawn. */
export function zoneMark(id: string, city: boolean): ZoneMark {
  if (PLANES.has(id)) return 'plane'
  if (city) return 'city'
  if (DUNGEONS.has(id)) return 'dungeon'
  return WATER.has(id) ? 'water' : null
}
