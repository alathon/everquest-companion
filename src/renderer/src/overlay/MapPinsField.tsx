// MapPinsField.tsx — everything the Map pins overlay draws inside its window: the zone's lines,
// the points of interest, the timer pins, the tracked points and the Achievements areas, each
// behind its own chip (mapPinsLayers.tsx), all placed through ONE whole-zone fit (mapTrack.ts
// `fitExtent`).
//
// A label near the right edge is drawn on the pin's LEFT, ending at the pin, so it never runs off
// the window (owner, 2026-10-13).

import { Fragment, useMemo, useState, type CSSProperties, type JSX } from 'react'
import type { MapData, MapPoint } from '@shared/maps'
import type { SlayerOverlayArea } from '@shared/slayerOverlay'
import { mobKey } from '@shared/mobKey'
import { AreaCircle } from '../features/maps/AreaCircle'
import { MapCanvas } from '../features/maps/MapCanvas'
import { DEFAULT_LAYERS, viewRect } from '../features/maps/mapGeometry'
import { TRACK_COLOR, placeInExtent, type ExtentFit, type TrackedPoint, type ZoneExtent } from '../features/maps/mapTrack'
import { labelRows } from '../features/maps/mobPins'
import { justDue, type TimerPin } from '../features/maps/respawnPins'
import type { CatalogPin } from '../features/maps/overlayPoints'
import type { CopySpot } from '../features/maps/waypoint'
import type { PinLayers } from './mapPinsLayers'
import { TIMER_SIZE, TRACKED_SIZE, labelFlips, timerLabel } from './markZones'

const TEXT = 'rgba(255,255,255,0.88)'
const SHADOW = '0 0 2px #000, 0 0 2px #000'
const POI_COLOR = '#e8a43c'
const TIMER_COLOR = '#ef5350'
/** The Maps tab's area tone: the app theme's info colour (MUI dark `info.main`). */
const AREA_COLOR = '#29b6f6'

/** Copy a mark's /waypoint; `mob` on the spot names the mob it is a spawn point of (waypoint.ts). */
export type CopyPin = (name: string, pin: CopySpot) => void

interface MarkProps {
  at: { px: number; py: number }
  w: number
  text: string
  color: string
  size: number
  shape: 'dot' | 'diamond'
  faint?: boolean
  /** Crawl mode: a mob you killed on this visit, drawn fainter still. */
  dim?: boolean
  /** A timer that has just come due: the mark grows, shrinks and glows. */
  pulse?: boolean
  onClick: () => void
  testId: string
}

/** The pulse, as a keyframe rule the overlay bundle carries itself (it loads no CSS framework). */
const PULSE_CSS = `@keyframes eqmp-pulse { from { transform: scale(1) rotate(45deg); box-shadow: 0 0 0 1px rgba(0,0,0,0.85); } to { transform: scale(2.2) rotate(45deg); box-shadow: 0 0 10px 3px #ef5350; } }`

/** The dot, animated while its timer has just come due. */
function pulseStyle(base: CSSProperties, pulse: boolean): CSSProperties {
  return pulse ? { ...base, animation: 'eqmp-pulse 0.6s ease-in-out infinite alternate' } : base
}

function dotStyle(size: number, shape: MarkProps['shape'], color: string, flip: boolean): CSSProperties {
  return {
    width: size,
    height: size,
    ...(flip ? { marginRight: -size / 2 } : { marginLeft: -size / 2 }),
    borderRadius: shape === 'dot' ? '50%' : 1,
    transform: shape === 'diamond' ? 'rotate(45deg)' : undefined,
    background: color,
    boxShadow: '0 0 0 1px rgba(0,0,0,0.85)',
    flexShrink: 0
  }
}

/**
 * One mark and its label. A FAINT mark (a point of interest) shows its name only while hovered:
 * every name at once buried the zone (owner, 2026-10-13); timers and tracked marks always carry
 * theirs. The label flips to the left of the mark when it would cross the right edge.
 */
/** A mark's opacity at rest (hovered, every mark is solid). */
function restOpacity(faint: boolean, dim: boolean): number {
  if (dim) return 0.3
  return faint ? 0.75 : 1
}

function Mark({ at, w, text, color, size, shape, faint = false, dim = false, pulse = false, onClick, testId }: MarkProps): JSX.Element {
  const [hot, setHot] = useState(false)
  const showText = !faint || hot
  const font = faint ? 9 : 10
  const flip = labelFlips(at.px, w, { size, text, font })
  return (
    <div
      data-testid={testId}
      data-mark
      onClick={onClick}
      onMouseEnter={() => {
        setHot(true)
      }}
      onMouseLeave={() => {
        setHot(false)
      }}
      style={{
        position: 'absolute',
        top: at.py,
        ...(flip ? { right: w - at.px } : { left: at.px }),
        transform: 'translateY(-50%)',
        display: 'flex',
        flexDirection: flip ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 3,
        cursor: 'pointer',
        opacity: hot ? 1 : restOpacity(faint, dim),
        zIndex: hot ? 5 : undefined
      }}
    >
      <span data-pulse={pulse ? 'true' : undefined} style={pulseStyle(dotStyle(size, shape, color, flip), pulse)} />
      {showText && (
        <span
          data-testid="map-pins-text"
          style={{ fontSize: font, color: TEXT, textShadow: SHADOW, whiteSpace: 'nowrap', pointerEvents: 'none' }}
        >
          {text}
        </span>
      )}
    </div>
  )
}

function labelColor(p: MapPoint): string {
  return `rgb(${String(p.r)},${String(p.g)},${String(p.b)})`
}

export interface MapPinsFieldProps {
  ext: ZoneExtent
  fit: ExtentFit
  w: number
  h: number
  data: MapData | null
  layers: PinLayers
  mobs: readonly CatalogPin[]
  timers: readonly TimerPin[]
  tracked: readonly TrackedPoint[]
  /** the Achievements areas on this zone (shared/slayerOverlay.ts) */
  areas: readonly SlayerOverlayArea[]
  /** Crawl mode's killed-this-visit mobs (`mobKey`s); empty while it is off (MapPinsCrawl.tsx). */
  crawled: ReadonlySet<string>
  nowMs: number
  onCopy: CopyPin
}

/** The zone's lines, drawn by the Maps tab's own canvas through a fixed whole-zone view. */
function Lines({ data, ext, fit, w, h }: { data: MapData; ext: ZoneExtent; fit: ExtentFit; w: number; h: number }): JSX.Element {
  const vp = useMemo(() => {
    // The map point at the window's centre under this fit, so the lines follow the user's zoom.
    const view = { cx: ext.minX + (w / 2 - fit.left) / fit.scale, cy: ext.minY + (h / 2 - fit.top) / fit.scale, scale: fit.scale }
    const size = { w, h }
    return { view, size, rect: viewRect(view, size) }
  }, [ext, fit.left, fit.top, fit.scale, w, h])
  return <MapCanvas lines={data.lines} vp={vp} layers={DEFAULT_LAYERS} ink={`${TRACK_COLOR}cc`} />
}

/** The picked Slayer counters' areas. The circle is inert; its label sits on a faint centre dot
 *  and shows on hover only, like a point's name (owner, 2026-10-29: "no reason to have extra
 *  noise if someone doesn't care about it"). */
function AreaMarks({ ext, fit, w, areas, onCopy }: MapPinsFieldProps): JSX.Element {
  return (
    <>
      {areas.map((a) => {
        const at = placeInExtent(ext, fit, a)
        const key = `${String(a.x)},${String(a.y)}`
        return (
          <Fragment key={key}>
            <AreaCircle testId="map-pins-area" at={at} r={a.r * fit.scale} tone={AREA_COLOR} />
            <Mark
              testId="map-pins-area-mark"
              at={at}
              w={w}
              text={a.text}
              color={AREA_COLOR}
              size={5}
              shape="dot"
              faint
              onClick={() => {
                onCopy(a.text, { x: a.x, y: a.y })
              }}
            />
          </Fragment>
        )
      })}
    </>
  )
}

function PoiMarks(props: MapPinsFieldProps): JSX.Element {
  const { ext, fit, w, data, mobs, crawled, onCopy } = props
  const labels = useMemo(() => labelRows(data?.points ?? []).map((r) => r.point), [data])
  return (
    <>
      {labels.map((p, i) => (
        <Mark
          key={`l${String(i)}`}
          testId="map-pins-label"
          at={placeInExtent(ext, fit, p)}
          w={w}
          text={p.display}
          color={labelColor(p)}
          size={5}
          shape="dot"
          faint
          onClick={() => {
            onCopy(p.display, { x: p.x, y: p.y, z: p.z })
          }}
        />
      ))}
      {mobs.map((m) => (
        <Mark
          key={m.key}
          testId="map-pins-poi"
          dim={crawled.size > 0 && crawled.has(mobKey(m.name))}
          at={placeInExtent(ext, fit, m)}
          w={w}
          text={m.name}
          color={POI_COLOR}
          size={6}
          shape="dot"
          faint
          onClick={() => {
            onCopy(m.name, { x: m.x, y: m.y, ...(m.z === undefined ? {} : { z: m.z }), mob: m.name })
          }}
        />
      ))}
    </>
  )
}

function TimerMarks({ ext, fit, w, timers, nowMs, onCopy }: MapPinsFieldProps): JSX.Element {
  return (
    <>
      {timers.flatMap((t) =>
        t.pins.map((pin, i) => (
          <Mark
            key={`${t.id}#${String(i)}`}
            testId="map-pins-timer"
            at={placeInExtent(ext, fit, pin)}
            w={w}
            text={timerLabel(t, nowMs)}
            color={TIMER_COLOR}
            size={TIMER_SIZE}
            shape="diamond"
            pulse={justDue(t, nowMs)}
            onClick={() => {
              onCopy(t.display, { x: pin.x, y: pin.y, ...(pin.z === undefined ? {} : { z: pin.z }), mob: t.display })
            }}
          />
        ))
      )}
    </>
  )
}

function TrackedMarks({ ext, fit, w, tracked, timers, layers, onCopy }: MapPinsFieldProps): JSX.Element {
  // A tracked mob with a running clock is drawn ONCE, as its timer mark (owner, 2026-10-13: the
  // name showed twice, once plain and once with "due"). Timers off, the tracked mark is back.
  const clocked = new Set(layers.timers ? timers.flatMap((t) => t.pins.map((p) => `${String(p.x)},${String(p.y)}`)) : [])
  return (
    <>
      {tracked.flatMap((p) =>
        p.pins.filter((pin) => !clocked.has(`${String(pin.x)},${String(pin.y)}`)).map((pin, i) => (
          <Mark
            key={`${p.id}#${String(i)}`}
            testId="map-pins-pin"
            at={placeInExtent(ext, fit, pin)}
            w={w}
            text={p.name}
            color={TRACK_COLOR}
            size={TRACKED_SIZE}
            shape="dot"
            onClick={() => {
              onCopy(p.name, { ...pin, ...(p.kind === 'mob' ? { mob: p.name } : {}) })
            }}
          />
        ))
      )}
    </>
  )
}

export function MapPinsField(props: MapPinsFieldProps): JSX.Element {
  const { data, layers, ext, fit, w, h } = props
  return (
    <>
      {layers.lines && data != null && <Lines data={data} ext={ext} fit={fit} w={w} h={h} />}
      {layers.achievements && <AreaMarks {...props} />}
      {layers.poi && <PoiMarks {...props} />}
      {layers.timers && (
        <>
          <style>{PULSE_CSS}</style>
          <TimerMarks {...props} />
        </>
      )}
      {layers.tracked && <TrackedMarks {...props} />}
    </>
  )
}
