// mapTrack.ts — the TRACK LIST: the mobs and map labels a user picked out of a zone, and where
// each one is. Pure: no React, no DOM beyond a `getItem/setItem` pair it is HANDED, so every rule
// is node-testable (tests/mapTrack.test.mts), the locMarker.ts arrangement.
//
// THE ASK (vorpaldicepress via the owner, 2026-10-13; requirements/map-waypoints.md): pick the
// rares, NPCs, zone lines and points of interest you care about on the Maps tab, see them in
// their own colour, and have the same list on a small overlay over the game's own map.
//
// AN ENTRY CARRIES ITS OWN POSITIONS. The overlay window does not load the mob catalog or the map
// pack, and it should not have to: it draws dots. So a tracked entry is written with its name and
// its spawn points already in map coordinates, as the Maps tab knew them when you tracked it. The
// catalog is committed data, so a stored position goes stale only on a data refresh, and
// re-tracking the row rewrites it.
//
// THE ZONE'S EXTENT IS STORED BESIDE THE LIST for the same reason: the overlay's four corners are
// the map's own bounds (what the game's map window fits), and the Maps tab is what loaded them.
// It is written whenever the tab draws a zone, so every zone with a tracked entry has one.
//
// ONE KEY, `eq.maps.track`, beside `eq.maps.loc`. localStorage is shared by every window of the
// app's origin and a write fires `storage` in the others, which is how the overlay hears a change
// made on the Maps tab without a channel through main.

import type { MapBounds } from '@shared/maps'

export const TRACK_KEY = 'eq.maps.track'

/** The tracked colour, one hex for both surfaces (the overlay draws without MUI's theme). Apart from
 *  the pins' warning orange, the wish lane's green and the /loc crosshair's blue. */
export const TRACK_COLOR = '#d27cff'

/** One spawn point or label position, in MAP coordinates. `z` only when a source stated one. */
export interface TrackedPin {
  x: number
  y: number
  z?: number
}

/** A spawn point as a tracked pin: its place, and its height when the page stated one (the
 *  /waypoint copy's; a share like `60%` is the pane's business, not the track list's). */
export function trackedPin(p: TrackedPin): TrackedPin {
  return p.z === undefined ? { x: p.x, y: p.y } : { x: p.x, y: p.y, z: p.z }
}

/** A tracked mob or map label in one zone. `id` is the pane row's id, unique within the zone. */
export interface TrackedPoint {
  zone: string
  id: string
  kind: 'mob' | 'label'
  name: string
  pins: TrackedPin[]
  /** Tracked because it is watched on the Timers tab (watchTrack.ts). Derived, never stored. */
  auto?: boolean
}

/** The map's extent: the four corners the overlay draws. */
export type ZoneExtent = Pick<MapBounds, 'minX' | 'maxX' | 'minY' | 'maxY'>

export interface TrackState {
  points: TrackedPoint[]
  extents: Record<string, ZoneExtent>
}

export interface TrackStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const EMPTY_TRACK: TrackState = { points: [], extents: {} }

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function readPin(v: unknown): TrackedPin | null {
  if (typeof v !== 'object' || v === null) return null
  const { x, y, z } = v as Record<string, unknown>
  if (!num(x) || !num(y)) return null
  return num(z) ? { x, y, z } : { x, y }
}

function readPoint(v: unknown): TrackedPoint | null {
  if (typeof v !== 'object' || v === null) return null
  const { zone, id, kind, name, pins } = v as Record<string, unknown>
  if (typeof zone !== 'string' || typeof id !== 'string' || typeof name !== 'string') return null
  if (kind !== 'mob' && kind !== 'label') return null
  if (!Array.isArray(pins)) return null
  const read = pins.map(readPin).filter((p): p is TrackedPin => p !== null)
  if (read.length === 0) return null
  return { zone, id, kind, name, pins: read }
}

function readExtent(v: unknown): ZoneExtent | null {
  if (typeof v !== 'object' || v === null) return null
  const { minX, maxX, minY, maxY } = v as Record<string, unknown>
  if (!num(minX) || !num(maxX) || !num(minY) || !num(maxY)) return null
  if (maxX <= minX || maxY <= minY) return null
  return { minX, maxX, minY, maxY }
}

function readExtents(v: unknown): Record<string, ZoneExtent> {
  const out: Record<string, ZoneExtent> = {}
  if (typeof v !== 'object' || v === null) return out
  for (const [zone, e] of Object.entries(v as Record<string, unknown>)) {
    const ext = readExtent(e)
    if (ext != null) out[zone] = ext
  }
  return out
}

/** Parse the stored text. Anything unreadable folds away entry by entry, never the whole list. */
export function parseTrack(raw: string | null): TrackState {
  if (raw == null || raw === '') return EMPTY_TRACK
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return EMPTY_TRACK
    const { points, extents } = parsed as Record<string, unknown>
    const out: TrackState = { points: [], extents: {} }
    if (Array.isArray(points)) out.points = points.map(readPoint).filter((p): p is TrackedPoint => p !== null)
    out.extents = readExtents(extents)
    return out
  } catch {
    return EMPTY_TRACK
  }
}

export function loadTrack(store: TrackStore = localStorage): TrackState {
  return parseTrack(store.getItem(TRACK_KEY))
}

export function saveTrack(state: TrackState, store: TrackStore = localStorage): TrackState {
  store.setItem(TRACK_KEY, JSON.stringify(state))
  return state
}

export function isTracked(state: TrackState, zone: string, id: string): boolean {
  return state.points.some((p) => p.zone === zone && p.id === id)
}

/** Add the entry, or remove it when it is already tracked. Order is the order tracked. */
export function toggleTracked(state: TrackState, point: TrackedPoint): TrackState {
  if (isTracked(state, point.zone, point.id))
    return { ...state, points: state.points.filter((p) => !(p.zone === point.zone && p.id === point.id)) }
  if (point.pins.length === 0) return state
  return { ...state, points: [...state.points, point] }
}

/** Forget every tracked entry in one zone, leaving the others alone. */
export function clearZone(state: TrackState, zone: string): TrackState {
  if (!state.points.some((p) => p.zone === zone)) return state
  return { ...state, points: state.points.filter((p) => p.zone !== zone) }
}

export function trackedIn(state: TrackState, zone: string | null): TrackedPoint[] {
  if (zone == null) return []
  return state.points.filter((p) => p.zone === zone)
}

/** Record a zone's extent. The same state back when nothing changed, so a caller can skip the write. */
export function withExtent(state: TrackState, zone: string, b: ZoneExtent): TrackState {
  const ext = readExtent(b)
  if (ext == null) return state
  const was = state.extents[zone]
  if (was?.minX === ext.minX && was.maxX === ext.maxX && was.minY === ext.minY && was.maxY === ext.maxY)
    return state
  return { ...state, extents: { ...state.extents, [zone]: ext } }
}

/**
 * A loaded map's bounds as an extent the overlay can fit, or null. An empty map file states all-zero
 * bounds and a one-label zone a single point: no span either way, so nothing can be placed in it.
 * One straight line has a span one way and still fits.
 */
export function usableExtent(b: ZoneExtent | null | undefined): ZoneExtent | null {
  if (b == null || !num(b.minX) || !num(b.maxX) || !num(b.minY) || !num(b.maxY)) return null
  if (b.maxX <= b.minX && b.maxY <= b.minY) return null
  return b
}

/** The extent the overlay fits: the loaded map's own when usable, else the one the Maps tab stored. */
export function overlayExtent(state: TrackState, zone: string | null, bounds: ZoneExtent | null | undefined): ZoneExtent | undefined {
  return usableExtent(bounds) ?? (zone == null ? undefined : state.extents[zone])
}

/** Where the zone lands in a w x h window: its top-left pixel, its size, and the scale. */
export interface ExtentFit {
  left: number
  top: number
  width: number
  height: number
  scale: number
}

/**
 * The zone fitted the way the game's map shows a whole zone: ONE scale, the larger that fits both
 * ways, centred (owner's screenshots, 2026-10-13: a tall zone fills the height and leaves parchment
 * either side). Sized to the map window's parchment, the overlay then matches the game's
 * whole-zone view; the old per-axis stretch put the pins off to the side.
 */
export function fitExtent(ext: ZoneExtent, w: number, h: number): ExtentFit {
  const ew = ext.maxX - ext.minX
  const eh = ext.maxY - ext.minY
  // One map unit is the floor for the division (mapGeometry.ts `MIN_SPAN`): a zero span on both
  // axes would fit at an infinite scale and place everything at NaN.
  const scale = Math.min(w / Math.max(1, ew), h / Math.max(1, eh))
  const width = ew * scale
  const height = eh * scale
  return { left: (w - width) / 2, top: (h - height) / 2, width, height, scale }
}

/** A map position → a pixel in the overlay, through the fit. */
export function placeInExtent(ext: ZoneExtent, fit: ExtentFit, p: { x: number; y: number }): { px: number; py: number } {
  return { px: fit.left + (p.x - ext.minX) * fit.scale, py: fit.top + (p.y - ext.minY) * fit.scale }
}

/**
 * The user's own zoom on the overlay, for matching a zoomed in-game map (owner, 2026-10-13):
 * how many times the whole-zone fit (`k`), and which map point sits at the window's centre.
 * Kept in MAP units, so it survives the window being resized.
 */
export interface OverlayView {
  k: number
  cx: number
  cy: number
}

function readView(v: unknown): OverlayView | null {
  if (typeof v !== 'object' || v === null) return null
  const { k, cx, cy } = v as Record<string, unknown>
  return num(k) && k > 0 && num(cx) && num(cy) ? { k, cx, cy } : null
}

/** The stored per-zone views. A view that is not three usable numbers folds away on its own. */
export function parseOverlayViews(raw: string | null): Record<string, OverlayView> {
  const out: Record<string, OverlayView> = {}
  if (raw == null || raw === '') return out
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return out
    for (const [zone, v] of Object.entries(parsed as Record<string, unknown>)) {
      const view = readView(v)
      if (view != null) out[zone] = view
    }
    return out
  } catch {
    return {}
  }
}

/** The fit for a view: the whole-zone fit when `view` is null, else zoomed and re-centred. */
export function viewFit(ext: ZoneExtent, w: number, h: number, view: OverlayView | null): ExtentFit {
  const base = fitExtent(ext, w, h)
  if (view == null) return base
  const scale = base.scale * view.k
  const left = w / 2 - (view.cx - ext.minX) * scale
  const top = h / 2 - (view.cy - ext.minY) * scale
  return { left, top, width: (ext.maxX - ext.minX) * scale, height: (ext.maxY - ext.minY) * scale, scale }
}

/** The zone and the window an overlay view is applied to. */
export interface ViewFrame {
  ext: ZoneExtent
  w: number
  h: number
}

function viewOf({ ext, w, h }: ViewFrame, fit: ExtentFit, k: number): OverlayView {
  return { k, cx: ext.minX + (w / 2 - fit.left) / fit.scale, cy: ext.minY + (h / 2 - fit.top) / fit.scale }
}

/** Zoom by `factor` keeping the map point under `at` (window pixels) where it is. */
export function zoomView(frame: ViewFrame, view: OverlayView | null, at: { x: number; y: number }, factor: number): OverlayView {
  const fit = viewFit(frame.ext, frame.w, frame.h, view)
  const k = Math.min(64, Math.max(0.1, (view?.k ?? 1) * factor))
  const applied = k / (view?.k ?? 1)
  const scale = fit.scale * applied
  const left = at.x - (at.x - fit.left) * applied
  const top = at.y - (at.y - fit.top) * applied
  return viewOf(frame, { ...fit, left, top, scale }, k)
}

/** Move the map by (dx, dy) pixels. */
export function panView(frame: ViewFrame, view: OverlayView | null, dx: number, dy: number): OverlayView {
  const fit = viewFit(frame.ext, frame.w, frame.h, view)
  return viewOf(frame, { ...fit, left: fit.left + dx, top: fit.top + dy }, view?.k ?? 1)
}
