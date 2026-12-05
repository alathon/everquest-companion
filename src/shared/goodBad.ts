// shared/goodBad.ts - the app's good / bad colours, and the colorblind-friendly set (owner,
// 2026-12-04: "i like your orange for red instead for colorblind mode"). Zero-import, like
// shared/uiScale.ts, so the theme, the overlay windows and node tests read one copy.
//
// STANDARD LOOK (the default): green for gains and good, red for losses and bad, amber for caution.
// These are theme.ts's success / error / warning tokens; nothing about them changes here.
//
// COLORBLIND-FRIENDLY LOOK (Preferences > Appearance, off by default): the Okabe-Ito colours, the
// common standard for red-green colour blindness (deuteranopia and protanopia, the most common
// kinds). Good is BLUE, bad is ORANGE, caution is YELLOW. Good is never green in this look: green
// beside orange is not safe for deuteranopia. Caution moves to yellow because the standard amber
// sits on top of the new orange.
//
// HOW A COLOUR FOLLOWS THE SWITCH. Inside the main window's MUI tree, through the tokens
// (`success.main`, `error.main`, `warning.main`): theme.ts swaps the palette. A good / bad colour
// drawn outside the tokens (an overlay, which is MUI-free; a shade of its own in the main window)
// uses `goodBadVar`: its own shade while the look is off, the set below while it is on, through a
// custom property each window's root carries only while the look is on.

export type GoodBadRole = 'good' | 'bad' | 'warn'

/** localStorage, shared by the main window and every overlay window: '1' is on, anything else off. */
export const COLORBLIND_KEY = 'eq.colorblind'

/** The standard look: theme.ts `success.main`, MUI's dark `error.main` (red 500), `warning.main`. */
export const GOOD_BAD_STANDARD: Readonly<Record<GoodBadRole, string>> = {
  good: '#5fbf72',
  bad: '#f44336',
  warn: '#e0a94a'
}

/** Okabe-Ito sky blue, orange and yellow, for the app's dark grounds (the contrast test measures). */
export const GOOD_BAD_COLORBLIND: Readonly<Record<GoodBadRole, string>> = {
  good: '#56b4e9',
  bad: '#e69f00',
  warn: '#f0e442'
}

/** The same roles on a LIGHT ground (the World map's Parchment and Ink styles): Okabe-Ito blue,
 *  vermillion and orange, since sky blue and yellow vanish on paper. */
export const GOOD_BAD_COLORBLIND_LIGHT: Readonly<Record<GoodBadRole, string>> = {
  good: '#0072b2',
  bad: '#d55e00',
  warn: '#e69f00'
}

/** The custom property a window's root sets for each role, only while the colorblind look is on. */
export const GOOD_BAD_VAR: Readonly<Record<GoodBadRole, string>> = {
  good: '--eqc-good',
  bad: '--eqc-bad',
  warn: '--eqc-warn'
}

/** Whether a stored value turns the colorblind look on. Absent (a fresh install) is off. */
export function readColorblind(raw: string | null): boolean {
  return raw === '1'
}

/** The three colours a window draws good, bad and caution in. */
export function goodBadPalette(colorblind: boolean): Readonly<Record<GoodBadRole, string>> {
  return colorblind ? GOOD_BAD_COLORBLIND : GOOD_BAD_STANDARD
}

/**
 * A good / bad colour drawn outside the theme tokens: `standard` (the site's own shade) while the
 * look is off, the colorblind set's colour while it is on. CSS only (a style or an sx value), never a
 * canvas or an SVG presentation attribute, which do not resolve `var()`.
 */
export function goodBadVar(role: GoodBadRole, standard: string): string {
  return `var(${GOOD_BAD_VAR[role]}, ${standard})`
}

/** The same as a see-through tint: `standard` must be an opaque colour, `pct` the opacity in percent. */
export function goodBadTint(role: GoodBadRole, standard: string, pct: number): string {
  return `color-mix(in srgb, ${goodBadVar(role, standard)} ${String(pct)}%, transparent)`
}

/**
 * `color` at the opacity a two-digit hex suffix states (`'66'` is 40%), for code that used to append
 * the suffix to a plain hex. A plain colour still gets the suffix, exactly as before; a `goodBadVar`
 * cannot take one, so it gets the same opacity through color-mix.
 */
export function withAlphaHex(color: string, alphaHex: string): string {
  if (!color.startsWith('var(')) return `${color}${alphaHex}`
  const pct = Math.round((Number.parseInt(alphaHex, 16) / 255) * 1000) / 10
  return `color-mix(in srgb, ${color} ${String(pct)}%, transparent)`
}

/** The custom properties a window's root carries: the colorblind set while on, none while off, so
 *  every `goodBadVar` falls back to its own shade and the standard look is exactly as it was. */
export function goodBadVars(colorblind: boolean): Record<string, string> {
  if (!colorblind) return {}
  const out: Record<string, string> = {}
  for (const role of ['good', 'bad', 'warn'] as const) out[GOOD_BAD_VAR[role]] = GOOD_BAD_COLORBLIND[role]
  return out
}
