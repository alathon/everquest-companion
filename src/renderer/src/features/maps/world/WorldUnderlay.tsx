// maps/world/WorldUnderlay.tsx — the canvas under the SVG layer: the style's map drawn ONCE per layout and
// style (and, for Ink, per zoom tier once a zoom settles), in poster space, then moved and scaled by CSS
// with the view, so a pan or a zoom never redraws it. Finished rasters are kept (a few), so switching
// back to a style is instant. A line setting never touches it: lines live in the SVG layer.

import { memo, useEffect, useRef, useState, type JSX } from 'react'
import type { WorldStyle } from '@shared/worldMap/linePrefs'
import type { View, WorldLayout } from '@shared/worldMap/layout'
import { WIN, type Site } from './underShared'
import { drawBasic } from './underBasic'
import { drawPaint, PAINT_SCALE } from './underPaint'
import { drawInk, inkTier, type KeepClear } from './underInk'

interface Raster {
  canvas: HTMLCanvasElement
  sc: number
}

const KEPT = new Map<string, Raster>()
const KEEP_MAX = 6

function keep(key: string, r: Raster): void {
  KEPT.set(key, r)
  for (const old of KEPT.keys()) {
    if (KEPT.size <= KEEP_MAX) break
    KEPT.delete(old)
  }
}

const dpr = (): number => Math.max(1, Math.min(2, window.devicePixelRatio || 1))

function render(style: WorldStyle, inp: { layout: WorldLayout; sites: readonly Site[]; clear: KeepClear; kunark: boolean; tier: number }): Raster {
  const s = inp.layout.sheet.s
  if (style === 'paint') return { canvas: drawPaint(inp.sites, inp.kunark), sc: PAINT_SCALE }
  if (style === 'ink') {
    const sc = Math.min(4096 / WIN.w, s * inp.tier * dpr())
    return { canvas: drawInk({ sites: inp.sites, clear: inp.clear, kunark: inp.kunark, unit: 1 / (s * inp.tier), sc }), sc }
  }
  const sc = Math.min(4096 / WIN.w, s * 2 * dpr())
  return { canvas: drawBasic(style, sc, 1 / s, inp.kunark), sc }
}

export interface UnderlayProps {
  style: WorldStyle
  layout: WorldLayout
  /** what each raster depends on: the land (zones drawn, Kunark), the figure's size, the bubbles (Ink keeps clear of them) */
  keys: { land: string; size: string; bubbles: string }
  sites: readonly Site[]
  clear: KeepClear
  kunark: boolean
  view: View
}

/** Ink's zoom tier, taken once a zoom has settled (280 ms), so a wheel spin redraws once. */
function useSettledTier(k: number): number {
  const [tier, setTier] = useState(() => inkTier(k))
  useEffect(() => {
    const t = setTimeout(() => setTier(inkTier(k)), 280)
    return () => clearTimeout(t)
  }, [k])
  return tier
}

export const WorldUnderlay = memo(function WorldUnderlay(p: UnderlayProps): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const tier = useSettledTier(p.view.k)
  const [drawn, setDrawn] = useState<{ sc: number; style: WorldStyle } | null>(null)
  const sc = drawn?.sc ?? null
  // Painted is drawn in poster space at a fixed scale: neither the size nor the bubbles redraw it
  const k = p.keys
  const key = p.style === 'paint' ? `paint|${k.land}` : p.style === 'ink' ? `ink|${k.land}|${k.size}|${k.bubbles}|t${String(tier)}` : `${p.style}|${k.land}|${k.size}`
  const { style, layout, sites, clear, kunark } = p
  useEffect(() => {
    let alive = true
    // after a paint, so the bubbles show first and the map fades in under them
    const id = window.setTimeout(() => {
      const r = KEPT.get(key) ?? render(style, { layout, sites, clear, kunark, tier })
      keep(key, r)
      const el = ref.current
      if (!alive || el === null) return
      el.width = r.canvas.width
      el.height = r.canvas.height
      el.getContext('2d')?.drawImage(r.canvas, 0, 0)
      el.style.width = `${String(r.canvas.width)}px`
      el.style.height = `${String(r.canvas.height)}px`
      setDrawn({ sc: r.sc, style })
    }, 16)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [key, style, layout, sites, clear, kunark, tier])
  const sh = p.layout.sheet
  const v = p.view
  const tx = v.x + (sh.ox + WIN.x * sh.s) * v.k
  const ty = v.y + (sh.oy + WIN.y * sh.s) * v.k
  const transform = sc === null ? undefined : `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${((v.k * sh.s) / sc).toFixed(5)})`
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-testid="world-underlay"
      data-style={p.style}
      data-drawn={drawn?.style ?? ''}
      style={{ position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform, pointerEvents: 'none', opacity: sc === null ? 0 : 1, transition: 'opacity .4s' }}
    />
  )
})
