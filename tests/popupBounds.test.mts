// EVERY POPUP STAYS INSIDE ITS WINDOW (owner rule, 2026-12-03, standing: "popup's should not be
// allowed to go off the screen, they should go up or at least be bound by the screen").
//
// lib/popupBounds.ts holds the rule twice: as the Popper.js modifiers every MUI Popper in the main
// window takes (the theme's MuiPopper default), and as `placeInside`, the same arithmetic for a card
// placed by hand (the overlay feed's hover card). This file pins the arithmetic, the modifiers'
// options, and the wiring: the theme default, and that every call site that replaces the default
// spreads the shared list. The e2e half (a real item card near the window's bottom opens inside the
// window) is tests/e2e/popup-bounds.e2e.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { POPUP_EDGE, POPUP_MODIFIERS, placeInside, popupMaxHeight, type PlaceInsideOptions } from '../src/renderer/src/lib/popupBounds'

const VIEW = { width: 1000, height: 800 }
const BELOW: PlaceInsideOptions = { prefer: 'below', gap: 4, edge: 8 }
const ABOVE: PlaceInsideOptions = { prefer: 'above', gap: 4, edge: 8 }
const anchorAt = (top: number, left = 100, h = 20, w = 120): { left: number; top: number; right: number; bottom: number } => ({ left, top, right: left + w, bottom: top + h })

function inside(p: { left: number; top: number }, card: { width: number; height: number }, edge = 8): boolean {
  const w = Math.min(card.width, VIEW.width - 2 * edge)
  const h = Math.min(card.height, VIEW.height - 2 * edge)
  return p.left >= edge && p.top >= edge && p.left + w <= VIEW.width - edge && p.top + h <= VIEW.height - edge
}

test('a card that fits on the preferred side opens there', () => {
  const card = { width: 300, height: 200 }
  const below = placeInside(anchorAt(100), card, VIEW, BELOW)
  assert.equal(below.side, 'below')
  assert.equal(below.top, 124)
  assert.equal(below.left, 100)
  const above = placeInside(anchorAt(500), card, VIEW, ABOVE)
  assert.equal(above.side, 'above')
  assert.equal(above.top, 500 - 4 - 200)
})

test('the owner case: a card on a row near the bottom opens ABOVE instead of running off', () => {
  const card = { width: 380, height: 420 }
  const p = placeInside(anchorAt(740), card, VIEW, BELOW)
  assert.equal(p.side, 'above')
  assert.equal(p.top, 740 - 4 - 420)
  assert.ok(inside(p, card))
})

test('a card that fits on neither side is slid inside the window, across its anchor', () => {
  const card = { width: 300, height: 600 }
  const p = placeInside(anchorAt(380), card, VIEW, BELOW)
  assert.equal(p.side, 'over')
  assert.ok(inside(p, card), JSON.stringify(p))
  assert.ok(p.top <= 380 && p.top + 600 >= 400, 'it still spans its anchor')
})

test('a card taller than the window is capped at the window less the edge gap, and starts at the edge', () => {
  const card = { width: 300, height: 2000 }
  const p = placeInside(anchorAt(400), card, VIEW, BELOW)
  assert.equal(p.maxHeight, VIEW.height - 16)
  assert.equal(p.top, 8)
})

test('left and right are clamped: a card near the right edge moves left, one past the left edge moves right', () => {
  const card = { width: 400, height: 100 }
  const right = placeInside(anchorAt(100, 900), card, VIEW, BELOW)
  assert.equal(right.left, VIEW.width - 8 - 400)
  const left = placeInside(anchorAt(100, -50), card, VIEW, BELOW)
  assert.equal(left.left, 8)
  const wide = placeInside(anchorAt(100, 300), { width: 5000, height: 100 }, VIEW, BELOW)
  assert.equal(wide.left, 8)
  assert.equal(wide.maxWidth, VIEW.width - 16)
})

test('every anchor position on a sweep lands the card inside the window', () => {
  const card = { width: 360, height: 330 }
  for (let top = 0; top <= VIEW.height - 20; top += 7) {
    for (const opts of [BELOW, ABOVE]) {
      const p = placeInside(anchorAt(top, (top * 3) % VIEW.width), card, VIEW, opts)
      assert.ok(inside(p, card), `${opts.prefer} at ${String(top)}: ${JSON.stringify(p)}`)
    }
  }
})

test('popupMaxHeight caps only a box taller than the window, leaving room for the edge gap and the margin', () => {
  assert.equal(popupMaxHeight(400, 14, 800), null)
  assert.equal(popupMaxHeight(800 - 16 - 14, 14, 800), null, 'exactly fits')
  assert.equal(popupMaxHeight(900, 14, 800), 800 - 16 - 14)
  assert.equal(popupMaxHeight(900, 0, 800, 4), 792)
  assert.equal(popupMaxHeight(50, 0, 10), 0, 'a window smaller than the gaps caps at zero, never negative')
})

test('the modifiers flip, slide on both axes with the edge gap, cap the height and re-place on resize', () => {
  const byName = new Map(POPUP_MODIFIERS.map((m) => [m.name, m]))
  const flip = byName.get('flip') as { enabled: boolean; options: Record<string, unknown> }
  assert.equal(flip.enabled, true)
  assert.deepEqual(flip.options, { padding: POPUP_EDGE, rootBoundary: 'viewport' })
  const po = byName.get('preventOverflow') as { enabled: boolean; options: Record<string, unknown> }
  assert.equal(po.enabled, true)
  assert.deepEqual(po.options, { mainAxis: true, altAxis: true, padding: POPUP_EDGE, rootBoundary: 'viewport' })
  assert.equal(POPUP_EDGE, 8)
  const fit = byName.get('eqFitViewportHeight') as { phase: string; fn: unknown }
  assert.equal(fit.phase, 'beforeRead', 'the cap must land before popperOffsets, flip and preventOverflow read the size')
  assert.equal(typeof fit.fn, 'function')
  const ro = byName.get('eqObservePopperSize') as { effect: unknown }
  assert.equal(typeof ro.effect, 'function')
})

// --- wiring ----------------------------------------------------------------------------------

const RENDERER = join(import.meta.dirname, '../src/renderer/src')
const read = (rel: string): string => readFileSync(join(RENDERER, rel), 'utf8')

function sources(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sources(full))
    else if (/\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

test('the theme gives every MUI Popper the shared modifiers by default', () => {
  const theme = read('theme/theme.ts')
  assert.match(theme, /import \{ POPUP_MODIFIERS \} from '\.\.\/lib\/popupBounds'/)
  assert.match(theme, /MuiPopper: \{ defaultProps: \{ modifiers: POPUP_MODIFIERS \} \}/)
  assert.match(theme, /\.\.\.popupBounds/)
})

test('a call site that replaces the default modifiers carries the shared list (derived from the tree)', () => {
  // `modifiers` passed at a call site REPLACES the theme default (MUI's resolveProps), so every such
  // site must spread or reuse POPUP_MODIFIERS, or it silently drops the rule.
  const sites: string[] = []
  for (const file of sources(RENDERER)) {
    const text = readFileSync(file, 'utf8')
    if (!/\bmodifiers(=\{|:\s)/.test(text)) continue
    const rel = relative(RENDERER, file).replace(/\\/g, '/')
    sites.push(rel)
    assert.match(text, /POPUP_MODIFIERS/, `${rel} passes Popper modifiers without the shared popup list`)
  }
  assert.ok(sites.includes('features/combat/FightPicker.tsx') && sites.includes('lib/clickThroughHover.ts'), sites.join(', '))
  for (const file of sources(RENDERER)) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /name: 'flip', enabled: false/, `${relative(RENDERER, file)} switches flip off`)
  }
})

test("the overlay feed's hand-placed card uses the shared arithmetic", () => {
  const layer = read('overlay/hoverCardLayer.tsx')
  assert.match(layer, /import \{ placeInside \} from '\.\.\/lib\/popupBounds'/)
  assert.match(layer, /placeInside\(/)
  // popupBounds is imported by the overlay bundle, which stays MUI-free.
  assert.doesNotMatch(read('lib/popupBounds.ts'), /from '@mui|from "@mui/)
})
