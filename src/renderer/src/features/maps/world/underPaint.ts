// maps/world/underPaint.ts — the Painted underlay (the owner's pick, 2026-12-03: "painted is great").
// Every land pixel blends the textures of the nearest zones' grounds (a soft Voronoi by zone: grass,
// canopy, jungle, dunes, snow, rock, swamp, lava, badlands), with a noise height field for hillshade
// (strongest in mountains), coasts darkened and a canvas grain; the sea runs deep to shallow toward the
// coast. Seeded, so it looks the same every load. Drawn once per layout (about 1065 x 810 pixels).

import { TERRAINS } from '@shared/worldMap/data'
import { hash2 } from '@shared/worldMap/layout'
import { WIN, ctx2d, fbm, landParts, siteGrid, vnoise, type Site } from './underShared'

type Rgb = readonly [number, number, number]

const RELIEF = [0.12, 0.2, 0.2, 0.25, 0.7, 1, 0.05, 0.8, 0.35]

const mixc = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

function texGreen(x: number, y: number, pal: { dark: Rgb; light: Rgb; s: number }): Rgb {
  const n = vnoise(x / pal.s, y / pal.s)
  const c = mixc(pal.dark, pal.light, n * 0.7 + fbm(x / 28, y / 28) * 0.3)
  return n < 0.32 ? mixc(c, [17, 40, 23], 0.45) : c
}

/** One terrain's texture at (x, y) in poster space. */
function tex(ti: number, x: number, y: number): Rgb {
  switch (ti) {
    case 0: {
      const c = mixc([112, 140, 70], [158, 170, 88], fbm(x / 18, y / 18))
      return vnoise(x / 2.5, y / 2.5) > 0.82 ? mixc(c, [80, 105, 50], 0.5) : c
    }
    case 1:
      return texGreen(x, y, { dark: [34, 64, 34], light: [74, 108, 52], s: 4.2 })
    case 2:
      return texGreen(x, y, { dark: [30, 82, 42], light: [92, 134, 60], s: 5 })
    case 3:
      return mixc([196, 164, 104], [232, 208, 148], 0.5 + 0.4 * Math.sin((x * 0.9 + y * 0.35) / 5.5 + fbm(x / 40, y / 40) * 7))
    case 4:
      return mixc([196, 207, 218], [246, 248, 250], fbm(x / 22, y / 22))
    case 5:
      return mixc([96, 84, 70], [156, 140, 116], fbm(x / 11, y / 11))
    case 6: {
      const c = mixc([66, 88, 58], [102, 120, 74], fbm(x / 14, y / 14))
      return vnoise(x / 8 + 5, y / 8 + 5) > 0.66 ? mixc(c, [56, 84, 84], 0.75) : c
    }
    case 7: {
      const c = mixc([48, 40, 40], [96, 72, 58], fbm(x / 13, y / 13))
      const r = Math.abs(vnoise(x / 15 + 3, y / 15 + 3) - 0.5)
      return r < 0.035 ? mixc(c, [238, 112, 40], 1 - r / 0.035) : c
    }
    default: {
      const c = mixc([138, 110, 76], [184, 154, 108], fbm(x / 16, y / 16))
      return Math.abs(vnoise(x / 6, y / 6) - 0.5) < 0.02 ? mixc(c, [90, 70, 50], 0.7) : c
    }
  }
}

/** A box blur of a mask, `r` pixels each way, horizontal then vertical. */
function blur(src: Float32Array, cw: number, ch: number, r: number): Float32Array {
  const t = new Float32Array(src.length)
  const o = new Float32Array(src.length)
  for (let y = 0; y < ch; y++) {
    let acc = 0
    for (let x = -r; x < cw; x++) {
      if (x + r < cw) acc += src[y * cw + x + r]
      if (x - r - 1 >= 0) acc -= src[y * cw + x - r - 1]
      if (x >= 0) t[y * cw + x] = acc / (2 * r + 1)
    }
  }
  for (let x = 0; x < cw; x++) {
    let acc = 0
    for (let y = -r; y < ch; y++) {
      if (y + r < ch) acc += t[(y + r) * cw + x]
      if (y - r - 1 >= 0) acc -= t[(y - r - 1) * cw + x]
      if (y >= 0) o[y * cw + x] = acc / (2 * r + 1)
    }
  }
  return o
}

interface Masks {
  land: Float32Array
  lake: Uint8ClampedArray
  near: Float32Array
}

function masks(cw: number, ch: number, sc: number, kunark: boolean): Masks {
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const x = ctx2d(c, { willReadFrequently: true })
  const lp = landParts(kunark)
  x.setTransform(sc, 0, 0, sc, -WIN.x * sc, -WIN.y * sc)
  x.fillStyle = '#fff'
  x.fill(new Path2D(lp.land))
  const landA = x.getImageData(0, 0, cw, ch).data
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.clearRect(0, 0, cw, ch)
  x.setTransform(sc, 0, 0, sc, -WIN.x * sc, -WIN.y * sc)
  for (const d of lp.lakes) x.fill(new Path2D(d))
  const lakeA = x.getImageData(0, 0, cw, ch).data
  const N = cw * ch
  const land = new Float32Array(N)
  const lake = new Uint8ClampedArray(N)
  for (let i = 0; i < N; i++) {
    lake[i] = lakeA[i * 4 + 3]
    land[i] = (landA[i * 4 + 3] / 255) * (1 - lake[i] / 255)
  }
  return { land, lake, near: blur(blur(land, cw, ch, 6), cw, ch, 6) }
}

/** Reused per pixel: each terrain's weight. */
const TW = new Float64Array(9)

/** The blended ground colour and relief at a land point. */
function ground(near: (x: number, y: number, r: number) => Site[], x: number, y: number): { c: Rgb; rel: number } {
  let cand = near(x, y, 2)
  if (cand.length === 0) cand = near(x, y, 3)
  let dmin = Infinity
  for (const st of cand) dmin = Math.min(dmin, (st.x - x) ** 2 + (st.y - y) ** 2)
  const dm = Math.sqrt(dmin)
  const tw = TW.fill(0)
  let sum = 0
  for (const st of cand) {
    const w = Math.exp(-(Math.sqrt((st.x - x) ** 2 + (st.y - y) ** 2) - dm) / 9)
    tw[TERRAINS.indexOf(st.t)] += w
    sum += w
  }
  if (sum === 0) {
    tw[0] = 1
    sum = 1
  }
  let r = 0
  let gg = 0
  let b = 0
  let rel = 0
  for (let t = 0; t < 9; t++) {
    if (tw[t] < 0.02 * sum) continue
    const w = tw[t] / sum
    const tc = tex(t, x, y)
    r += tc[0] * w
    gg += tc[1] * w
    b += tc[2] * w
    rel += RELIEF[t] * w
  }
  return { c: [r, gg, b], rel }
}

function landPixel(near: (x: number, y: number, r: number) => Site[], x: number, y: number, nb: number): Rgb {
  const { c, rel } = ground(near, x, y)
  const h1 = fbm(x / 26, y / 26) * rel
  const h2 = fbm((x - 2.2) / 26, (y - 2.2) / 26) * rel
  const shade = Math.max(0.55, Math.min(1.4, 1 + (h1 - h2) * 16 + (h1 - 0.3 * rel) * 0.25))
  const coast = 0.72 + 0.28 * Math.min(1, Math.max(0, (nb - 0.45) / 0.45))
  return [c[0] * shade * coast, c[1] * shade * coast, c[2] * shade * coast]
}

/** The scale the Painted raster is drawn at (pixels per poster unit). */
export const PAINT_SCALE = Math.min(0.75, 1100 / WIN.w)

/** The Painted underlay. `sites`: each drawn zone's ground at its poster spot. */
export function drawPaint(sites: readonly Site[], kunark: boolean): HTMLCanvasElement {
  const sc = PAINT_SCALE
  const cw = Math.round(WIN.w * sc)
  const ch = Math.round(WIN.h * sc)
  const m = masks(cw, ch, sc, kunark)
  const near = siteGrid(sites, 70)
  const out = document.createElement('canvas')
  out.width = cw
  out.height = ch
  const ctx = ctx2d(out)
  const img = ctx.createImageData(cw, ch)
  const D = img.data
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      const idx = j * cw + i
      const x = WIN.x + (i + 0.5) / sc
      const y = WIN.y + (j + 0.5) / sc
      const nb = m.near[idx]
      const sw = (fbm(x / 60, y / 25) - 0.5) * (0.4 + nb)
      const sea: Rgb = m.lake[idx] > 0 ? [70, 112, 122] : [36 + nb * 56 + sw * 22, 66 + nb * 58 + sw * 22, 88 + nb * 44 + sw * 18]
      const a = m.land[idx]
      const c = a > 0.01 ? mixc(sea, landPixel(near, x, y, nb), a) : sea
      const g = (hash2(i, j) - 0.5) * 9 + Math.sin(i * 1.7) * Math.sin(j * 1.7) * 2.5
      // fade into the plain sea colour at the image's edges so no seam shows against the figure
      const ef = Math.min(1, Math.min(i, cw - 1 - i, j, ch - 1 - j) / 40)
      const o = idx * 4
      D[o] = 36 + (c[0] + g - 36) * ef
      D[o + 1] = 66 + (c[1] + g - 66) * ef
      D[o + 2] = 88 + (c[2] + g - 88) * ef
      D[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return out
}
