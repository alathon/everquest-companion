// lib/popupBounds.ts — every popup stays inside its window (owner rule, 2026-12-03, standing:
// "popup's should not be allowed to go off the screen, they should go up or at least be bound by
// the screen").
//
// Two halves, one rule:
//   1. POPUP_MODIFIERS: the Popper.js modifiers every MUI Popper in the main window gets. The theme
//      sets them as MuiPopper's default `modifiers` (theme/theme.ts), so every Tooltip card (the item
//      card, the spell card, the mob card, the gear compare pair, the BiS slot card) and every bare
//      Popper takes them without a word at the call site. A call site that passes its own
//      `modifiers` replaces the default, so it spreads this list first (clickThroughHover.ts,
//      FightPicker.tsx).
//   2. placeInside: the same rule as plain arithmetic, for a card positioned by hand (the overlay
//      feed's hover card, overlay/hoverCardLayer.tsx). Pure, so tests/popupBounds.test.mts pins it.
//
// The rule, in order: open on the preferred side when the card fits there; otherwise on the other
// side when it fits there; otherwise wherever it fits best, slid so it stays inside the window. A
// card taller than the window is capped at the window's height less the edge gap and scrolls inside.
// It is placed again when its own size changes (an item card first paints a spinner and grows when
// its lookup lands).
//
// MUI-free and alias-free on purpose: the overlay bundle imports it, and the unit tests import it
// without the renderer's path aliases.

/** Gap every popup keeps from the window's edges, in CSS px. */
export const POPUP_EDGE = 8

// ---------------------------------------------------------------------------------------------
// The MUI Popper half
// ---------------------------------------------------------------------------------------------

/** The slice of Popper.js's modifier state the two custom modifiers read. */
export interface PopperState {
  elements: { popper: HTMLElement }
  rects: { popper: { height: number } }
}

/** Data attribute (`data-eq-popup-fit`) marking a height cap THIS file set, so it never clears a caller's own style. */
const FIT_MARK = 'data-eq-popup-fit'

/**
 * The height cap for a popup's box, or null when it fits. Pure: `natural` is the box's full
 * content height (border box, as if uncapped), `outer` what the popper adds around the box (the
 * tooltip's margin toward its anchor), `viewport` the window's height.
 */
export function popupMaxHeight(natural: number, outer: number, viewport: number, edge = POPUP_EDGE): number | null {
  const room = Math.max(0, viewport - 2 * edge - outer)
  return natural > room + 0.5 ? Math.floor(room) : null
}

/**
 * Caps the popper's box (a Tooltip's `.MuiTooltip-tooltip`, a Popper's Paper) at the window's height
 * and lets it scroll. `beforeRead`, the first phase: Popper.js measures the popper once before any
 * modifier runs, so this corrects that measurement before `popperOffsets`, `flip` and
 * `preventOverflow` read it, and all three place the capped card. Only when the card is taller than the window: a cap with `overflow: auto` would clip
 * a card's shadow and its arrow, so a card that fits is left exactly as it was drawn.
 * `scrollHeight` is the box's full content height whether capped or not, so a card that is capped
 * stays capped on the next pass instead of flickering.
 */
const fitViewportHeight = {
  name: 'eqFitViewportHeight',
  enabled: true,
  phase: 'beforeRead' as const,
  fn({ state }: { state: PopperState }): void {
    const box = state.elements.popper.firstElementChild
    if (!(box instanceof HTMLElement)) return
    const natural = box.scrollHeight + (box.offsetHeight - box.clientHeight)
    const outer = Math.max(0, state.rects.popper.height - box.offsetHeight)
    const cap = popupMaxHeight(natural, outer, document.documentElement.clientHeight)
    if (cap !== null) {
      box.setAttribute(FIT_MARK, '')
      box.style.maxHeight = `${String(cap)}px`
      box.style.overflowY = 'auto'
      state.rects.popper.height = Math.min(state.rects.popper.height, cap + outer)
    } else if (box.hasAttribute(FIT_MARK)) {
      box.removeAttribute(FIT_MARK)
      box.style.maxHeight = ''
      box.style.overflowY = ''
    }
  }
}

/**
 * Places the popper again whenever its own size changes. Popper.js listens to scroll and resize of
 * the window only, and MUI re-places a popper only when the POPPER re-renders, not when the card
 * inside it does: an item card that opens on a spinner and grows when its lookup lands kept the
 * spinner's placement and ran off the bottom. Size, not position, is observed, so the update it
 * triggers cannot trigger it again.
 */
const observePopperSize = {
  name: 'eqObservePopperSize',
  enabled: true,
  phase: 'main' as const,
  fn(): void {
    // Everything happens in the effect.
  },
  effect({ state, instance }: { state: PopperState; instance: { update: () => unknown } }): (() => void) | undefined {
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => {
      void instance.update()
    })
    ro.observe(state.elements.popper)
    const box = state.elements.popper.firstElementChild
    if (box) ro.observe(box)
    return () => {
      ro.disconnect()
    }
  }
}

/**
 * THE popup modifiers. `flip` opens the card on the opposite side (above a `bottom` card, below a
 * `top` one, left of a `right` one) when it does not fit where it was asked for. `preventOverflow`
 * then slides it on BOTH axes to stay inside the window (`mainAxis` is the horizontal axis for a
 * top/bottom placement and the vertical one for left/right; `altAxis` is the other), with the edge
 * gap. `tether` stays on: a card that fits neither above nor below is slid only as far as it must,
 * so it still covers its anchor's span rather than drifting away from it. Module scope, one array
 * identity for every popper (BasePopper rebuilds the Popper.js instance when `modifiers` changes).
 */
export const POPUP_MODIFIERS = [
  { name: 'flip', enabled: true, options: { padding: POPUP_EDGE, rootBoundary: 'viewport' as const } },
  { name: 'preventOverflow', enabled: true, options: { mainAxis: true, altAxis: true, padding: POPUP_EDGE, rootBoundary: 'viewport' as const } },
  fitViewportHeight,
  observePopperSize
]

// ---------------------------------------------------------------------------------------------
// The hand-placed half
// ---------------------------------------------------------------------------------------------

export interface AnchorBox {
  left: number
  top: number
  right: number
  bottom: number
}

export interface PlaceInsideOptions {
  /** the side tried first */
  prefer: 'above' | 'below'
  /** gap between the card and its anchor */
  gap: number
  /** gap between the card and every window edge */
  edge: number
}

export interface Placed {
  left: number
  top: number
  /** the side it opened on; 'over' when it fits neither and is slid across its anchor */
  side: 'above' | 'below' | 'over'
  /** the card's caps: the window less the edge gap on each side */
  maxWidth: number
  maxHeight: number
}

/**
 * Where a hand-placed card goes: the same rule as POPUP_MODIFIERS. All numbers in one pixel space
 * (the caller converts, overlay/hoverCardLayer.tsx divides by the pane's zoom afterwards).
 * The card's size is taken capped at the window, so a card that is too tall still lands inside.
 */
export function placeInside(
  anchor: AnchorBox,
  card: { width: number; height: number },
  view: { width: number; height: number },
  opts: PlaceInsideOptions
): Placed {
  const { gap, edge } = opts
  const maxWidth = Math.max(0, view.width - 2 * edge)
  const maxHeight = Math.max(0, view.height - 2 * edge)
  const w = Math.min(card.width, maxWidth)
  const h = Math.min(card.height, maxHeight)
  const aboveTop = anchor.top - gap - h
  const belowTop = anchor.bottom + gap
  const fitsAbove = aboveTop >= edge
  const fitsBelow = belowTop + h <= view.height - edge
  const first = opts.prefer
  const second = first === 'above' ? 'below' : 'above'
  const fits = { above: fitsAbove, below: fitsBelow }
  const topOf = { above: aboveTop, below: belowTop }
  let side: Placed['side']
  let top: number
  if (fits[first]) {
    side = first
    top = topOf[first]
  } else if (fits[second]) {
    side = second
    top = topOf[second]
  } else {
    side = 'over'
    // The side with more room, then slid inside: the card necessarily spans its anchor.
    const roomAbove = anchor.top - edge
    const roomBelow = view.height - edge - anchor.bottom
    top = roomAbove > roomBelow ? aboveTop : belowTop
  }
  top = Math.min(Math.max(top, edge), Math.max(edge, view.height - edge - h))
  const left = Math.min(Math.max(anchor.left, edge), Math.max(edge, view.width - edge - w))
  return { left, top, side, maxWidth, maxHeight }
}
