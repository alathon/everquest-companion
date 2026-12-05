// shared/dockPanel.ts — where a docked panel sits and how big it is (owner, 2026-12-05, of the Quests tab's
// Wiki guide panel: "panel can be wider, maybe they can change the size somehow, expandable, or full app or
// dockable below ... it should remember how they left it"). PURE: the shape, the defaults, the limits, how a
// stored value is read back, and the room a panel docked on the right takes from the page. The panel itself
// is lib/DockPanel.tsx; a tab keeps one layout per panel it docks (the Quests tab: questViewPrefs.ts).

/** On the right beside the page (the default), across the bottom of the page, or over the whole window. */
export type DockMode = 'side' | 'below' | 'full'

export const DOCK_MODES: readonly DockMode[] = ['side', 'below', 'full']

export interface DockLayout {
  mode: DockMode
  /** px, the panel's width while docked on the right */
  width: number
  /** px, the panel's height while docked below */
  height: number
}

/** The gap between a panel and the window's edge (the Quests side panel's 12 px since it was built). */
export const DOCK_MARGIN = 12
/** The narrowest and the shortest a panel may be dragged. */
export const DOCK_MIN_WIDTH = 320
export const DOCK_MIN_HEIGHT = 180
/** What a drag always leaves of the window beside or above the panel. */
export const DOCK_KEEP = 160
/** One arrow-key press on the panel's edge. */
export const DOCK_KEY_STEP = 32

/** The side panel as it was built (380 px on the right), and a third of a 1080 px window below. */
export const DOCK_DEFAULT: DockLayout = { mode: 'side', width: 380, height: 360 }

const clamp = (v: number, lo: number, hi: number): number => Math.round(Math.min(Math.max(v, lo), Math.max(lo, hi)))

/** A width the window has room for: at least the minimum, never past what leaves `DOCK_KEEP` of the window. */
export const clampDockWidth = (width: number, windowWidth: number): number => clamp(width, DOCK_MIN_WIDTH, windowWidth - DOCK_KEEP)

/** A height the window has room for, the same way. */
export const clampDockHeight = (height: number, windowHeight: number): number => clamp(height, DOCK_MIN_HEIGHT, windowHeight - DOCK_KEEP)

const isMode = (v: unknown): v is DockMode => typeof v === 'string' && (DOCK_MODES as readonly string[]).includes(v)
const size = (v: unknown, min: number, dflt: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : dflt)

/** A stored layout over `dflt`: anything not a mode or a size at least the minimum is the default's. */
export function readDockLayout(raw: unknown, dflt: DockLayout = DOCK_DEFAULT): DockLayout {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return dflt
  const r = raw as Record<string, unknown>
  return { mode: isMode(r.mode) ? r.mode : dflt.mode, width: size(r.width, DOCK_MIN_WIDTH, dflt.width), height: size(r.height, DOCK_MIN_HEIGHT, dflt.height) }
}

/** The room a page leaves on its right for the panel: its width and margin while docked on the right on a
 *  wide window; nothing below (the page scrolls above it), full (it covers the page) or on a narrow window
 *  (a bottom sheet). */
export function dockRoom(layout: DockLayout | undefined, wide: boolean, windowWidth: number): number {
  if (layout === undefined || !wide || layout.mode !== 'side') return 0
  return clampDockWidth(layout.width, windowWidth) + DOCK_MARGIN
}

/** The layout after a key on the panel's edge: arrows widen or narrow it (side) or raise or lower it
 *  (below), Home puts the default size back; null for any other key. */
export function dockKeyResize(layout: DockLayout, key: string, win: { width: number; height: number }, dflt: DockLayout = DOCK_DEFAULT): DockLayout | null {
  if (key === 'Home') return { ...layout, width: dflt.width, height: dflt.height }
  if (layout.mode === 'side') {
    const by = key === 'ArrowLeft' ? DOCK_KEY_STEP : key === 'ArrowRight' ? -DOCK_KEY_STEP : 0
    return by === 0 ? null : { ...layout, width: clampDockWidth(layout.width + by, win.width) }
  }
  if (layout.mode === 'below') {
    const by = key === 'ArrowUp' ? DOCK_KEY_STEP : key === 'ArrowDown' ? -DOCK_KEY_STEP : 0
    return by === 0 ? null : { ...layout, height: clampDockHeight(layout.height + by, win.height) }
  }
  return null
}
