// StatLineOverlay — the one-line custom overlay (owner, 2026-11-27: "a very very small 1 line
// overlay where they can just pick/choose the things they want to include").
//
// One line: the stats the player picked, in their order, each a short label and its value, and the
// pin at the right end. Pinned, the line is click-through except for the pin's corner (main's
// 'tail' hot zone, overlayHotZone.ts). Unpinned, the picker and the background / text-size footer
// open under the line. The window's height is the content's (overlayLayout.ts FIT_HEIGHT_KINDS),
// so it is one line tall while pinned and grows for the picker; its width is the player's.
//
// The stat list lives in shared/statLine.ts; the values in statLineCells.ts, read from the code the
// meters, the XP overlay and the Overview cards already run.

import { type JSX, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { STAT_LINE_LABEL, statLineIds } from '@shared/statLine'
import { OVERLAY_FONT } from '../../../shared/overlayFont'
import { BgFooter } from './BgFooter'
import { HeaderControls } from './OverlayHeader'
import { StatLinePicker } from './StatLinePicker'
import { fitChanged, overlayFitRequest } from './overlayFit'
import { statLineCells, type StatCell } from './statLineCells'
import { useOverlayChrome } from './useOverlayChrome'
import { useStatLineValues } from './useStatLineValues'

/** This window's accent: a soft violet, none of the other overlays' colours. */
const ACCENT = '#b9a2f0'
const ACCENT_BG = 'rgba(185,162,240,0.2)'
const DIM = 'rgba(255,255,255,0.45)'

/**
 * The height the window's content wants: each child's FULL height, the picker's scrolled-off rows
 * included. The root is capped to the window (`maxHeight: 100vh`) so a picker cut short by the
 * bottom of the screen scrolls; measuring the root itself would then only ever ask for what it has.
 */
function naturalHeight(el: HTMLElement): number {
  let h = el.offsetHeight - el.clientHeight
  for (const c of Array.from(el.children)) {
    const child = c as HTMLElement
    h += child.scrollHeight + child.offsetHeight - child.clientHeight
  }
  return h
}

/** Ask main for the height the window's content needs (the con card's arrangement, simpler: this
 *  window has no exit animation and no empty queue to stay quiet for). */
function useFitHeight(ref: React.RefObject<HTMLDivElement | null>): void {
  const sent = useRef<number | null>(null)
  const measure = useCallback(() => {
    const el = ref.current
    if (el === null) return
    const want = overlayFitRequest(naturalHeight(el), 0)
    if (!fitChanged(sent.current, want)) return
    sent.current = want
    window.eqOverlay.fitHeight(want)
  }, [ref])
  useLayoutEffect(measure)
  useEffect(() => {
    const el = ref.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, measure])
}

function Cell({ cell, first }: { cell: StatCell; first: boolean }): JSX.Element {
  return (
    <span data-testid="stat-line-cell" data-stat={cell.id} aria-label={STAT_LINE_LABEL[cell.id]}>
      {!first && <span style={{ color: 'rgba(255,255,255,0.25)', margin: '0 6px' }}>·</span>}
      <span style={{ fontSize: 9, letterSpacing: 0.4, textTransform: 'uppercase', color: DIM }}>{cell.label}</span>{' '}
      <span
        data-testid="stat-line-value"
        style={{ fontWeight: 700, color: ACCENT, fontVariantNumeric: 'tabular-nums' }}
      >
        {cell.value}
      </span>
      {cell.unit !== '' && <span style={{ fontSize: 9, color: DIM }}> {cell.unit}</span>}
      {cell.detail !== '' && <span style={{ fontSize: 10, color: DIM }}> {cell.detail}</span>}
    </span>
  )
}

export default function StatLineOverlay(): JSX.Element {
  const { locked, bgAlpha, textScale, hovering, config, patch, toggleLock, dragRegion, noDrag } = useOverlayChrome()
  const stored = config?.lineStats
  const ids = statLineIds(stored)
  const cells = statLineCells(ids, useStatLineValues(ids))
  const root = useRef<HTMLDivElement>(null)
  useFitHeight(root)

  return (
    <div
      ref={root}
      data-testid="stat-line-overlay"
      style={{
        width: '100%',
        maxHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: OVERLAY_FONT,
        color: '#f2f2f2',
        background: `rgba(14,17,21,${bgAlpha})`,
        border: locked ? '1px solid rgba(255,255,255,0.04)' : `1px solid ${ACCENT}66`,
        borderRadius: 6,
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      <div
        data-testid="stat-line-row"
        style={{ ...dragRegion, display: 'flex', alignItems: 'center', gap: 6, padding: '1px 4px 1px 8px', flexShrink: 0 }}
      >
        {/* The text size zooms the stats, never the pin: the hot zone at the right end is measured
            against an unzoomed control (overlayHotZone.ts TAIL_BAND_PX). */}
        <div
          data-testid="stat-line-cells"
          style={{ zoom: textScale, flexGrow: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontSize: 12 }}
        >
          {cells.length === 0 ? (
            <span style={{ fontSize: 10.5, color: DIM }}>No stats picked - unpin to pick some.</span>
          ) : (
            cells.map((c, i) => <Cell key={c.id} cell={c} first={i === 0} />)
          )}
        </div>
        <HeaderControls chrome={{ locked, hovering, noDrag, toggleLock }} iconAccentBg={ACCENT_BG} />
      </div>
      {!locked && <StatLinePicker stored={stored} accent={ACCENT} patch={patch} noDrag={noDrag} />}
      {!locked && <BgFooter accent={ACCENT} bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} />}
    </div>
  )
}
