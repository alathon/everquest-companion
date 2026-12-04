// maps/world/underBasic.ts — the Dark and Parchment underlays, drawn once per layout and style on a canvas
// in poster space: sea with faint waves, a shallow halo along the coast, the land (Kunark's tinted apart),
// soft terrain patches where the poster paints snow, forest, desert, swamp, mountains and badlands, the
// coast line and the lakes. Labels are the SVG layer's.

import type { Terrain } from '@shared/worldMap/data'
import { worldLand } from '@shared/worldMap/scene'
import { landParts, posterCanvas, vnoise } from './underShared'

interface BasicPalette {
  sea: string
  land: string
  kun: string
  landOp: number
  lake: string
  shallow: string
  coast: string
  coastOp: number
  coastW: number
  wave: string
  waveOp: number
  patchOp: number
  T: Readonly<Record<Terrain, string>>
}

const PALETTES: Readonly<Record<'dark' | 'parch', BasicPalette>> = {
  dark: {
    sea: '#0b0e13', land: '#27312b', kun: '#302a20', landOp: 0.78, lake: '#13242e', shallow: '#1b2935', coast: '#a9b8a8', coastOp: 0.35, coastW: 1,
    wave: '#3b5266', waveOp: 0.22, patchOp: 0.9,
    T: { plains: '#465638', forest: '#22472f', jungle: '#1e4c31', desert: '#6e5a37', snow: '#6f7a87', swamp: '#2b4740', mountains: '#55493d', volcanic: '#5c342b', waste: '#54463a' }
  },
  parch: {
    sea: 'transparent', land: '#a9bd76', kun: '#c49a63', landOp: 0.88, lake: '#a9c6c6', shallow: '#c3d3c4', coast: '#3b2e1e', coastOp: 0.8, coastW: 1.3,
    wave: '#6b8a94', waveOp: 0.4, patchOp: 0.95,
    T: { plains: '#b9cb81', forest: '#5d8944', jungle: '#4b8a43', desert: '#e2c88c', snow: '#eef3f4', swamp: '#7f9b67', mountains: '#9c7b55', volcanic: '#4c4447', waste: '#b98d5b' }
  }
}

/** A tile of two faint wave strokes, repeated over the sea. */
function wavePattern(ctx: CanvasRenderingContext2D, p: BasicPalette): CanvasPattern | null {
  const t = document.createElement('canvas')
  t.width = 48
  t.height = 24
  const x = t.getContext('2d')
  if (x === null) return null
  x.strokeStyle = p.wave
  x.lineWidth = 1
  x.globalAlpha = p.waveOp
  x.stroke(new Path2D('M2 8 q6 -4 12 0 t12 0'))
  x.globalAlpha = p.waveOp * 0.7
  x.stroke(new Path2D('M26 20 q6 -4 12 0 t12 0'))
  return ctx.createPattern(t, 'repeat')
}

function patches(ctx: CanvasRenderingContext2D, p: BasicPalette, kunark: boolean): void {
  for (const [k, cx, cy, rx, ry] of worldLand(kunark).patches) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    const c = p.T[k]
    g.addColorStop(0, hexA(c, p.patchOp))
    g.addColorStop(0.6, hexA(c, p.patchOp * 0.75))
    g.addColorStop(1, hexA(c, 0))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx * 1.25, ry * 1.25)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function hexA(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${String((n >> 16) & 255)},${String((n >> 8) & 255)},${String(n & 255)},${a.toFixed(3)})`
}

/** The Dark or Parchment underlay at `sc` pixels per poster unit; `unit` is one screen pixel in poster units. */
export function drawBasic(style: 'dark' | 'parch', sc: number, unit: number, kunark: boolean): HTMLCanvasElement {
  const p = PALETTES[style]
  const { canvas, ctx } = posterCanvas(sc)
  const parts = landParts(kunark)
  const land = new Path2D(parts.land)
  const pat = wavePattern(ctx, p)
  if (pat !== null) {
    ctx.fillStyle = pat
    ctx.fillRect(-600, -500, 2700, 2300)
  }
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = p.shallow
  ctx.lineWidth = 14
  ctx.stroke(land)
  ctx.globalAlpha = p.landOp
  for (const c of [...parts.continents, ...parts.isles]) {
    ctx.fillStyle = c.kunark ? p.kun : p.land
    ctx.fill(new Path2D(c.d))
  }
  ctx.save()
  ctx.clip(land)
  patches(ctx, p, kunark)
  ctx.restore()
  ctx.globalAlpha = p.coastOp
  ctx.strokeStyle = p.coast
  ctx.lineWidth = p.coastW * unit
  ctx.stroke(land)
  ctx.globalAlpha = 1
  for (const d of parts.lakes) {
    const q = new Path2D(d)
    ctx.fillStyle = p.lake
    ctx.fill(q)
    ctx.globalAlpha = p.coastOp
    ctx.stroke(q)
    ctx.globalAlpha = 1
  }
  return canvas
}

let PAPER: string | null = null

/** The Parchment style's paper, generated once (a data URL for the figure's background). */
export function paperUrl(): string {
  if (PAPER !== null) return PAPER
  const c = document.createElement('canvas')
  c.width = 900
  c.height = 700
  const x = c.getContext('2d')
  if (x === null) return ''
  const im = x.createImageData(900, 700)
  const D = im.data
  for (let j = 0; j < 700; j++) {
    for (let i = 0; i < 900; i++) {
      const n = 0.5 * vnoise(i / 110, j / 110) + 0.3 * vnoise(i / 34 + 9, j / 34 + 9) + 0.2 * vnoise(i / 9, j / 9) - 0.5
      const e = Math.max(0, Math.hypot((i - 450) / 450, (j - 350) / 350) - 0.75) * 40
      const o = (j * 900 + i) * 4
      D[o] = 232 + n * 46 - e
      D[o + 1] = 213 + n * 50 - e * 1.1
      D[o + 2] = 168 + n * 52 - e * 1.4
      D[o + 3] = 255
    }
  }
  x.putImageData(im, 0, 0)
  PAPER = c.toDataURL('image/jpeg', 0.85)
  return PAPER
}
