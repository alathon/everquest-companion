// leveling/guide/guideColors.ts — the guide's colours, from the approved mockup (2026-11-28).
// Solo is a darker gold, group the app's blue; the heatmap shades each cell against the range's
// best, and the winner gets a solid fill (owner: the winner must stand out "more drastic").

import type { GuidePick, GuideView } from '@shared/levelingGuide'

export const SOLO_COLOR = '#c4952f'
export const GROUP_COLOR = '#338ced'
/** Text on a solid winner fill. */
export const INK_ON_FILL = '#0b0d11'

/**
 * The S / G mark after a number as a small badge: white letter on the Solo / Group switch's hue
 * (owner, 2026-11-28: "shouldn't G be blue on this page also?"; 2026-11-29: "nope still
 * yellow/orange", a 10px dark letter on the gold winner fill read as a speck). Solo is a darker
 * gold than the fill so the badge still reads on it, and every badge has a thin dark border.
 */
export const MODE_BADGE: Record<'S' | 'G', { bg: string; fg: string }> = {
  S: { bg: '#8a6514', fg: '#ffffff' },
  G: { bg: GROUP_COLOR, fg: '#ffffff' }
}

/**
 * The runners-up (owner, 2026-11-29: "show me the 2nd and 3rd runner up"): silver for 2nd, bronze
 * for 3rd, as an inset ring and a small numbered badge, quieter than the winner's solid gold.
 */
export const PLACE_COLOR: Record<2 | 3, string> = { 2: '#c9ced6', 3: '#c98a5c' }

const SHADE_RGB: Record<GuidePick, string> = { A: '217,178,95', S: '196,149,47', G: '51,140,237' }
const BEST_RGB: Record<GuidePick, string> = { A: '240,200,103', S: '224,171,58', G: '79,159,245' }

/** Potential has no solo/group split: it always shades in the All gold. */
export function shadePick(view: GuideView, pick: GuidePick): GuidePick {
  return view === 'potential' ? 'A' : pick
}

/** A non-winning cell: faint at 0, stronger toward the range's best rate. */
export function cellShade(pick: GuidePick, share: number): string {
  const t = Math.max(0, Math.min(1, share))
  return `rgba(${SHADE_RGB[pick]},${(0.08 + 0.34 * t).toFixed(3)})`
}

export function bestFill(pick: GuidePick): string {
  return `rgb(${BEST_RGB[pick]})`
}

/** A light ring plus a glow in the winner's own colour. */
export function bestGlow(pick: GuidePick): string {
  return `0 0 0 2px #e9e6df, 0 0 16px 2px rgba(${BEST_RGB[pick]},.6)`
}

/**
 * The row a click lights for 5 seconds (owner, 2026-11-29: "so i can easily see easier which zone
 * maps to that level 50"): teal, a hue none of the gold winner, the silver / bronze runners-up, the
 * blue group badge or the winner's white ring uses. Rails in the gaps above and below the row, a
 * faint wash over its cells, an accent bar on the zone name.
 */
export const ROW_FLASH_COLOR = '#5eead4'
export const ROW_FLASH_WASH = 'rgba(94,234,212,.12)'
