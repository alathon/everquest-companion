// shared/worldMap/linePrefs.ts — the World map's line settings (owner, 2026-12-04: "allow users to change
// the COLOR and glow and width and TYPE of line in a settings area for this"). Pure.
//
// TWO LINES, EACH WITH ITS OWN SETTINGS: the route (primary: thick, saturated, cased, a soft glow, a
// moving dash) and the zone links (secondary: thin, muted; owner 2026-12-03, "on painted, the lines
// blend into the route now"). PER STYLE, because a colour that reads on Painted's dark land is lost on
// Parchment's paper: each style keeps its own defaults and the player's changes to them. Only the
// changes are stored; a value that does not read back is the style's default.

export type WorldStyle = 'paint' | 'dark' | 'parch' | 'ink'

export const WORLD_STYLES: readonly WorldStyle[] = ['paint', 'dark', 'parch', 'ink']

export const WORLD_STYLE_LABEL: Readonly<Record<WorldStyle, string>> = { paint: 'Painted', dark: 'Dark', parch: 'Parchment', ink: 'Ink' }

/** dashed and dotted are still; flow is a dash that moves along the line */
export type LineType = 'solid' | 'dashed' | 'dotted' | 'flow'

export const LINE_TYPES: readonly LineType[] = ['solid', 'dashed', 'dotted', 'flow']

export const LINE_TYPE_LABEL: Readonly<Record<LineType, string>> = { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted', flow: 'Moving dash' }

export interface LineStyle {
  /** #rrggbb */
  color: string
  /** 0 = none, 100 = strong */
  glow: number
  /** screen pixels at the fitted zoom */
  width: number
  type: LineType
}

export type WorldLine = 'route' | 'links'

export type WorldLines = Record<WorldLine, LineStyle>

/** What the player may set a width to, per line. */
export const WIDTH_RANGE: Readonly<Record<WorldLine, readonly [number, number]>> = { route: [1.5, 8], links: [0.5, 4] }

export const WORLD_LINE_DEFAULTS: Readonly<Record<WorldStyle, WorldLines>> = {
  paint: { route: { color: '#ffc83d', glow: 60, width: 3.6, type: 'flow' }, links: { color: '#f2e6c8', glow: 0, width: 1, type: 'solid' } },
  dark: { route: { color: '#e8bb55', glow: 45, width: 3.2, type: 'flow' }, links: { color: '#6b7484', glow: 0, width: 1.1, type: 'solid' } },
  parch: { route: { color: '#b3401a', glow: 20, width: 3.2, type: 'flow' }, links: { color: '#8a7550', glow: 0, width: 1.1, type: 'solid' } },
  ink: { route: { color: '#8a3b1e', glow: 0, width: 3.4, type: 'dashed' }, links: { color: '#3d6b7a', glow: 0, width: 1.6, type: 'dashed' } }
}

/** What is stored: per style, per line, only the fields the player changed. */
export type WorldLinePrefs = Partial<Record<WorldStyle, Partial<Record<WorldLine, Partial<LineStyle>>>>>

export const WORLD_LINES_KEY = 'eq.maps.world.lines'

const HEX = /^#[0-9a-f]{6}$/i

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** One line's settings: each stored field that reads back, over the style's default. */
export function normaliseLine(raw: unknown, line: WorldLine, base: LineStyle): LineStyle {
  if (raw === null || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const [lo, hi] = WIDTH_RANGE[line]
  return {
    color: typeof r.color === 'string' && HEX.test(r.color) ? r.color.toLowerCase() : base.color,
    glow: typeof r.glow === 'number' && Number.isFinite(r.glow) ? Math.round(clamp(r.glow, 0, 100)) : base.glow,
    width: typeof r.width === 'number' && Number.isFinite(r.width) ? Math.round(clamp(r.width, lo, hi) * 10) / 10 : base.width,
    type: typeof r.type === 'string' && (LINE_TYPES as readonly string[]).includes(r.type) ? (r.type as LineType) : base.type
  }
}

/** The style's two lines with the player's changes. */
export function worldLines(prefs: WorldLinePrefs, style: WorldStyle): WorldLines {
  const own = prefs[style] ?? {}
  const d = WORLD_LINE_DEFAULTS[style]
  return { route: normaliseLine(own.route, 'route', d.route), links: normaliseLine(own.links, 'links', d.links) }
}

/** The stored document read back: unknown styles, lines and fields dropped. */
export function readWorldLinePrefs(raw: unknown): WorldLinePrefs {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: WorldLinePrefs = {}
  for (const style of WORLD_STYLES) {
    const s = (raw as Record<string, unknown>)[style]
    if (s === null || typeof s !== 'object') continue
    const lines = worldLines({ [style]: s as WorldLinePrefs[WorldStyle] }, style)
    const changed = diffLines(lines, WORLD_LINE_DEFAULTS[style])
    if (changed !== undefined) out[style] = changed
  }
  return out
}

function diffLines(lines: WorldLines, base: WorldLines): Partial<Record<WorldLine, Partial<LineStyle>>> | undefined {
  const out: Partial<Record<WorldLine, Partial<LineStyle>>> = {}
  for (const line of ['route', 'links'] as const) {
    const d: Partial<LineStyle> = {}
    for (const f of ['color', 'glow', 'width', 'type'] as const) if (lines[line][f] !== base[line][f]) Object.assign(d, { [f]: lines[line][f] })
    if (Object.keys(d).length > 0) out[line] = d
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/** The prefs with one field of one line of one style set (normalised; back to the default drops it). */
export function setWorldLine(prefs: WorldLinePrefs, style: WorldStyle, line: WorldLine, patch: Partial<LineStyle>): WorldLinePrefs {
  const now = worldLines(prefs, style)
  const next: WorldLines = { ...now, [line]: normaliseLine({ ...now[line], ...patch }, line, now[line]) }
  const changed = diffLines(next, WORLD_LINE_DEFAULTS[style])
  const out = withoutStyle(prefs, style)
  if (changed !== undefined) out[style] = changed
  return out
}

/** Reset to style defaults: the style's own changes dropped, the other styles kept. */
export function resetWorldLines(prefs: WorldLinePrefs, style: WorldStyle): WorldLinePrefs {
  return withoutStyle(prefs, style)
}

function withoutStyle(prefs: WorldLinePrefs, style: WorldStyle): WorldLinePrefs {
  const out: WorldLinePrefs = {}
  for (const s of WORLD_STYLES) if (s !== style && prefs[s] !== undefined) out[s] = prefs[s]
  return out
}

/** The SVG dash pattern for a line type at width `w` (screen pixels); undefined = solid. */
export function lineDash(type: LineType, w: number): string | undefined {
  if (type === 'solid') return undefined
  if (type === 'dotted') return `0.1 ${(w * 2.4).toFixed(2)}`
  return `${(w * 3).toFixed(2)} ${(w * 2).toFixed(2)}`
}

/** The glow under a line: a wider, fainter stroke of its colour; null = none. */
export function lineGlow(l: LineStyle): { width: number; opacity: number } | null {
  if (l.glow <= 0) return null
  return { width: l.width + 2 + (l.glow / 100) * 10, opacity: 0.12 + (l.glow / 100) * 0.38 }
}
