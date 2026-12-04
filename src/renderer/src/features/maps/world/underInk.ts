// maps/world/underInk.ts — the Ink underlay: a hand-inked map. The coast drawn twice with hatching on the
// water side, wave marks at sea, and each zone's ground as scattered symbols (peaks, hills, tree clumps,
// swamp tufts, desert stipple, snow peaks, lava peaks) in the land nearest that zone's poster spot, kept
// clear of bubbles, labels and roads. Seeded, so it looks the same every load.
//
// SYMBOLS KEEP THEIR SIZE ON SCREEN AND FILL IN WHEN ZOOMED (owner, PoC review 2026-12-03). The view
// redraws this at zoom tiers once a zoom settles (`inkTier`): at tier t a symbol is drawn 1/t as large in
// poster units and the spacing shrinks with it, so a zoomed-in map shows more symbols, never bigger ones.
// The keep-clear test and the land test read two low-resolution masks (O(1) per dart).

import { WIN, ctx2d, landParts, nearestSite, posterCanvas, seeded, siteGrid, type Site } from './underShared'

const INK = '#1d1a16'
const PAPER = '#f7f4ec'

/** What symbols must stay off: bubbles (circles), label blocks (boxes), links (segments); poster units. */
export interface KeepClear {
  circles: readonly (readonly [number, number, number])[]
  boxes: readonly (readonly [number, number, number, number])[]
  segs: readonly (readonly [number, number, number, number])[]
}

/** The zoom tier a view scale `k` draws Ink at: 1, 2 or 4. */
export function inkTier(k: number): number {
  return k < 1.6 ? 1 : k < 3.2 ? 2 : 4
}

const f = (v: number): string => v.toFixed(2)

/** A mask in poster space, one pixel per poster unit: the alpha channel, read back. */
function mask(draw: (x: CanvasRenderingContext2D) => void): { a: Uint8ClampedArray; w: number } {
  const c = document.createElement('canvas')
  c.width = WIN.w
  c.height = WIN.h
  const x = ctx2d(c, { willReadFrequently: true })
  x.setTransform(1, 0, 0, 1, -WIN.x, -WIN.y)
  draw(x)
  return { a: x.getImageData(0, 0, WIN.w, WIN.h).data, w: WIN.w }
}

function maskHit(m: { a: Uint8ClampedArray; w: number }, x: number, y: number): boolean {
  const i = Math.round(x - WIN.x)
  const j = Math.round(y - WIN.y)
  if (i < 0 || j < 0 || i >= WIN.w || j >= WIN.h) return false
  return m.a[(j * m.w + i) * 4 + 3] > 127
}

function hatchAndWaves(coasts: readonly string[], land: Path2D, rnd: () => number): { hatch: string; waves: string } {
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  probe.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden')
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  probe.appendChild(tmp)
  document.body.appendChild(probe)
  const cv = ctx2d(document.createElement('canvas'))
  let hatch = ''
  for (const d of coasts) {
    tmp.setAttribute('d', d)
    const L = tmp.getTotalLength()
    for (let at = 0; at < L; at += 5.5) {
      if (rnd() < 0.12) continue
      const p = tmp.getPointAtLength(at)
      const q = tmp.getPointAtLength(Math.min(L, at + 1))
      let nx = -(q.y - p.y)
      let ny = q.x - p.x
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      if (cv.isPointInPath(land, p.x + nx * 4, p.y + ny * 4)) {
        nx = -nx
        ny = -ny
      }
      const a = 7.5
      const b = a + 3 + rnd() * 5
      if (cv.isPointInPath(land, p.x + nx * b, p.y + ny * b)) continue
      hatch += `M${f(p.x + nx * a)} ${f(p.y + ny * a)}L${f(p.x + nx * b)} ${f(p.y + ny * b)}`
    }
  }
  probe.remove()
  let waves = ''
  const pts: [number, number][] = []
  for (let n = 0; n < 900 && pts.length < 70; n++) {
    const x = 40 + rnd() * 1380
    const y = 90 + rnd() * 1020
    if (pts.some((w) => Math.hypot(w[0] - x, w[1] - y) < 70)) continue
    if ([[0, 0], [28, 0], [-28, 0], [0, 22], [0, -22]].some(([dx, dy]) => cv.isPointInPath(land, x + dx, y + dy))) continue
    pts.push([x, y])
    waves += `M${f(x - 8)} ${f(y)}q2 -3 4 0t4 0t4 0t4 0`
  }
  return { hatch, waves }
}

interface Ink {
  line: string
  fill: string
  crown: string
}

const KEEP: Readonly<Record<string, number>> = { mountains: 1, snow: 0.75, volcanic: 0.95, forest: 1, jungle: 1, swamp: 0.7, desert: 0.85, waste: 0.55, plains: 0.2 }

function peak(o: Ink, { x, y, z }: { x: number; y: number; z: number }, filled: boolean): void {
  o.line += `M${f(x - 7 * z)} ${f(y + 4 * z)}L${f(x)} ${f(y - 7 * z)}L${f(x + 7 * z)} ${f(y + 4 * z)}`
  o.fill += filled ? `M${f(x - 7 * z)} ${f(y + 4 * z)}L${f(x)} ${f(y - 7 * z)}L${f(x + 7 * z)} ${f(y + 4 * z)}Z` : `M${f(x)} ${f(y - 7 * z)}L${f(x + 7 * z)} ${f(y + 4 * z)}L${f(x + 1.5 * z)} ${f(y + 4 * z)}Z`
}
const tree = (o: Ink, cx: number, cy: number, r: number): void => {
  o.crown += `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`
  o.line += `M${f(cx)} ${f(cy + r)}l0 ${f(r * 0.8)}`
}
const dot = (o: Ink, cx: number, cy: number, r: number): void => {
  o.fill += `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`
}

interface Pen {
  o: Ink
  x: number
  y: number
  /** the symbol's size this time (the screen unit, a little jittered) */
  z: number
  /** the screen-pixel unit in poster units at this tier */
  m: number
  rnd: () => number
}

const SYMBOLS: Readonly<Record<string, (p: Pen) => void>> = {
  mountains: ({ o, x, y, z, rnd }) => {
    peak(o, { x, y, z }, false)
    if (rnd() < 0.4) o.line += `M${f(x + 5 * z)} ${f(y + 4 * z)}L${f(x + 10 * z)} ${f(y - 2 * z)}L${f(x + 14 * z)} ${f(y + 4 * z)}`
  },
  snow: ({ o, x, y, z, m, rnd }) => {
    if (rnd() < 0.55) o.line += `M${f(x - 6 * z)} ${f(y + 3 * z)}L${f(x)} ${f(y - 6 * z)}L${f(x + 6 * z)} ${f(y + 3 * z)}M${f(x - 2 * z)} ${f(y - 3 * z)}l${f(2 * m)} ${f(1.5 * m)}l${f(2 * m)} ${f(-1.5 * m)}`
    else for (const [dx, dy] of [[-3, 0], [2, -2], [1, 3]]) dot(o, x + dx * m, y + dy * m, 0.7 * m)
  },
  volcanic: ({ o, x, y, z, m }) => {
    peak(o, { x, y, z }, true)
    o.line += `M${f(x - 2 * z)} ${f(y - 9 * z)}l${f(m)} ${f(-3.5 * m)}M${f(x + 2 * z)} ${f(y - 9 * z)}l${f(-m)} ${f(-3.5 * m)}M${f(x)} ${f(y - 10 * z)}l0 ${f(-4 * m)}`
  },
  forest: ({ o, x, y, z }) => trees(o, { x, y, z }, 2.7),
  jungle: ({ o, x, y, z }) => trees(o, { x, y, z }, 3.3),
  swamp: ({ o, x, y, m }) => {
    o.line += `M${f(x - 3 * m)} ${f(y)}l${f(m)} ${f(-4 * m)}M${f(x)} ${f(y)}l0 ${f(-5 * m)}M${f(x + 3 * m)} ${f(y)}l${f(-m)} ${f(-4 * m)}M${f(x - 5 * m)} ${f(y)}l${f(10 * m)} 0`
  },
  desert: ({ o, x, y, m, rnd }) => {
    for (let i = 0; i < 4; i++) dot(o, x + (rnd() - 0.5) * 9 * m, y + (rnd() - 0.5) * 7 * m, 0.65 * m)
  },
  waste: ({ o, x, y, m }) => {
    o.line += `M${f(x - 5 * m)} ${f(y)}l${f(3 * m)} ${f(-2 * m)}l${f(2 * m)} ${f(3 * m)}l${f(3 * m)} ${f(-2 * m)}`
    dot(o, x + 4 * m, y + 3 * m, 0.6 * m)
  },
  plains: ({ o, x, y, m, rnd }) => {
    o.line += rnd() < 0.6 ? `M${f(x - 5 * m)} ${f(y)}q${f(5 * m)} ${f(-5 * m)} ${f(10 * m)} 0` : `M${f(x - 2 * m)} ${f(y)}l${f(m)} ${f(-3 * m)}M${f(x + m)} ${f(y)}l0 ${f(-3.5 * m)}`
  }
}

function trees(o: Ink, { x, y, z }: { x: number; y: number; z: number }, size: number): void {
  const r = size * z
  tree(o, x - 3.2 * z, y, r)
  tree(o, x + 3.2 * z, y, r)
  tree(o, x, y - 3.7 * z, r)
}

/** One symbol of terrain `t` at (x, y); `m` is the screen-pixel unit in poster units at this tier. */
function symbol(o: Ink, t: string, p: { x: number; y: number; m: number }, rnd: () => number): void {
  const z = (0.8 + rnd() * 0.45) * p.m
  ;(SYMBOLS[t] ?? SYMBOLS.plains)({ o, ...p, z, rnd })
}

export interface InkInput {
  sites: readonly Site[]
  clear: KeepClear
  kunark: boolean
  /** one screen pixel in poster units at this tier (1 / (sheet scale x tier)) */
  unit: number
  /** pixels per poster unit of the raster */
  sc: number
}

function blockMask(clear: KeepClear, pad: number): { a: Uint8ClampedArray; w: number } {
  return mask((x) => {
    x.fillStyle = '#000'
    x.strokeStyle = '#000'
    for (const [cx, cy, r] of clear.circles) {
      x.beginPath()
      x.arc(cx, cy, r + pad, 0, Math.PI * 2)
      x.fill()
    }
    for (const [x0, y0, x1, y1] of clear.boxes) x.fillRect(x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad)
    x.lineWidth = 2 * pad
    for (const [ax, ay, bx, by] of clear.segs) {
      x.beginPath()
      x.moveTo(ax, ay)
      x.lineTo(bx, by)
      x.stroke()
    }
  })
}

/** No dart within `sp` of (x, y) in the 5 x 5 cells round it. */
function spaced(grid: ReadonlyMap<string, [number, number]>, p: { gx: number; gy: number; x: number; y: number }, sp: number): boolean {
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const o = grid.get(`${String(p.gx + i)},${String(p.gy + j)}`)
      if (o !== undefined && (o[0] - p.x) ** 2 + (o[1] - p.y) ** 2 < sp * sp) return false
    }
  }
  return true
}

function scatter(inp: InkInput, land: { a: Uint8ClampedArray; w: number }, rnd: () => number): Ink {
  const m = inp.unit * 0.7
  const block = blockMask(inp.clear, 9.5 * m)
  const near = siteGrid(inp.sites, 80)
  const SP = 12.5 * m
  const cell = SP / Math.SQRT2
  const grid = new Map<string, [number, number]>()
  const out: Ink = { line: '', fill: '', crown: '' }
  const ok = (x: number, y: number): boolean => maskHit(land, x, y) && maskHit(land, x + 7 * m, y) && maskHit(land, x - 7 * m, y) && maskHit(land, x, y + 6 * m) && maskHit(land, x, y - 8 * m) && !maskHit(block, x, y)
  const tries = Math.round(16000 / (m * m))
  const pts: [number, number][] = []
  for (let n = 0; n < tries; n++) {
    const x = 50 + rnd() * 1360
    const y = 100 + rnd() * 1000
    const gx = Math.floor(x / cell)
    const gy = Math.floor(y / cell)
    if (!spaced(grid, { gx, gy, x, y }, SP) || !ok(x, y)) continue
    grid.set(`${String(gx)},${String(gy)}`, [x, y])
    pts.push([x, y])
  }
  pts.sort((a, b) => a[1] - b[1])
  for (const [x, y] of pts) {
    const st = nearestSite(near, x, y)
    if (st === null || rnd() > (KEEP[st.t] ?? 0)) continue
    symbol(out, st.t, { x, y, m }, rnd)
  }
  return out
}

/** The Ink underlay at one zoom tier. */
export function drawInk(inp: InkInput): HTMLCanvasElement {
  const parts = landParts(inp.kunark)
  const land = new Path2D(parts.land)
  const lakes = parts.lakes.map((d) => new Path2D(d))
  const rnd = seeded(20261203)
  const { hatch, waves } = hatchAndWaves(parts.coasts, land, rnd)
  const landMask = mask((x) => {
    x.fillStyle = '#000'
    x.fill(land)
    x.globalCompositeOperation = 'destination-out'
    for (const q of lakes) x.fill(q)
  })
  const sym = scatter(inp, landMask, seeded(77))
  const { canvas, ctx: x } = posterCanvas(inp.sc)
  const m = inp.unit * 0.7
  x.strokeStyle = INK
  x.globalAlpha = 0.75
  x.lineWidth = 0.8
  x.stroke(new Path2D(hatch))
  x.globalAlpha = 0.6
  x.lineWidth = 0.9
  x.stroke(new Path2D(waves))
  x.globalAlpha = 1
  x.lineWidth = 10.5
  x.stroke(land)
  x.strokeStyle = PAPER
  x.lineWidth = 8
  x.stroke(land)
  x.fillStyle = PAPER
  x.fill(land)
  x.strokeStyle = INK
  x.lineWidth = 1.7
  x.stroke(land)
  x.lineWidth = 1.4
  for (const q of lakes) {
    x.fill(q)
    x.stroke(q)
  }
  x.lineWidth = Math.max(0.35, 1 * m)
  x.stroke(new Path2D(sym.line))
  x.fillStyle = INK
  x.fill(new Path2D(sym.fill))
  const cr = new Path2D(sym.crown)
  x.fillStyle = PAPER
  x.fill(cr)
  x.lineWidth = Math.max(0.3, 0.9 * m)
  x.stroke(cr)
  return canvas
}

