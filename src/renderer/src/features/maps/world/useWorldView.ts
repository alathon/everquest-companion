// maps/world/useWorldView.ts — the World map's pan and zoom: drag to pan, wheel or pinch to zoom about the
// pointer, buttons to zoom and fit. A press that does not move picks the zone under it (or clears the
// pick); a double press jumps to the zone's map. The view is state, but the heavy layers are memoized on
// the zoom only, so a pan moves two transforms and redraws nothing.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { zoomView, type View } from '@shared/worldMap/layout'

export interface ViewApi {
  view: View
  setView: (v: View) => void
  zoomBy: (f: number) => void
  dragging: boolean
}

interface Press {
  x: number
  y: number
  v: View
  moved: number
}

function zoneAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y)
  const g = el?.closest('[data-z]')
  return g instanceof Element ? g.getAttribute('data-z') : null
}

/** `resetKey`: the view goes back to the fit when it changes (the figure's size), not when a count moves a bubble. */
export function useWorldView(fig: RefObject<HTMLDivElement | null>, fit: View, on: { pick: (z: string | null) => void; jump: (z: string) => void }, resetKey: string): ViewApi {
  const [view, setViewState] = useState<View>(fit)
  const [dragging, setDragging] = useState(false)
  const live = useRef({ view, on })
  useEffect(() => {
    live.current = { view, on }
  })
  // a resize resets the view; a step finished or a loot line does not take away the player's zoom
  const fitNow = useRef(fit)
  fitNow.current = fit
  useEffect(() => setViewState(fitNow.current), [resetKey])
  const frame = useRef(0)
  const setView = useCallback((v: View) => {
    live.current.view = v
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => setViewState(live.current.view))
  }, [])
  const zoomBy = useCallback(
    (f: number) => {
      const el = fig.current
      if (el !== null) setView(zoomView(live.current.view, f, el.clientWidth / 2, el.clientHeight / 2))
    },
    [fig, setView]
  )
  useEffect(() => {
    const el = fig.current
    if (el === null) return
    let press: Press | null = null
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const b = el.getBoundingClientRect()
      setView(zoomView(live.current.view, Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top))
    }
    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0 || (e.target as Element).closest('[data-world-ui]') !== null) return
      el.setPointerCapture(e.pointerId)
      press = { x: e.clientX, y: e.clientY, v: live.current.view, moved: 0 }
    }
    const onMove = (e: PointerEvent): void => {
      if (press === null || e.buttons === 0) return
      const dx = e.clientX - press.x
      const dy = e.clientY - press.y
      press.moved = Math.max(press.moved, Math.hypot(dx, dy))
      if (press.moved <= 4) return
      setDragging(true)
      setView({ ...press.v, x: press.v.x + dx, y: press.v.y + dy })
    }
    const onUp = (e: PointerEvent): void => {
      if (press === null) return
      if (press.moved <= 4) live.current.on.pick(zoneAt(e.clientX, e.clientY))
      press = null
      setDragging(false)
    }
    const onDouble = (e: MouseEvent): void => {
      const z = zoneAt(e.clientX, e.clientY)
      if (z !== null) live.current.on.jump(z)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('dblclick', onDouble)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('dblclick', onDouble)
      cancelAnimationFrame(frame.current)
    }
  }, [fig, setView])
  return { view, setView, zoomBy, dragging }
}

/** The figure's size, followed by a ResizeObserver (a small change is ignored). */
export function useFigureSize(fig: RefObject<HTMLDivElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = fig.current
    if (el === null) return
    const read = (): void => {
      const w = el.clientWidth
      const h = el.clientHeight
      setSize((s) => (Math.abs(s.w - w) < 2 && Math.abs(s.h - h) < 2 ? s : { w, h }))
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fig])
  return size
}
