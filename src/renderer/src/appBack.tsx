// appBack — the React seam between the mouse's Back button and the app's back contract (JOS-201).
//
// The main process forwards ONE fact ("Back was pressed in this window", src/main/appBack.ts). The
// answer to "back to what" lives here, because it is a question about what the reader is looking
// at: an open drill-down, and behind it the navigation origin a deep link parked (JOS-43,
// navOrigin.ts). The resolution ORDER is the pure part and lives in backTargets.ts.
//
// WHY THE PROVIDER SITS ABOVE `App` (main.tsx) RATHER THAN INSIDE IT: the app-level answer is a
// FALLBACK, not a stack entry. React runs effects children-first, so an `App`-level registration
// would land BELOW any drill that mounted in the same commit only by accident of ordering — and
// "the last thing to try" is a slot, not a race. `useBackFallback` fills that slot; `useBackTarget`
// pushes the affordances in front of it.
//
// WHAT REGISTERS, and why the list is short: a target is a Back AFFORDANCE THE USER CAN SEE — the
// loot drill's arrow and the mob page's named Back, which are also the two receivers of the JOS-43
// `NavBack` object. Each registers exactly the expression its own button already runs, so the
// mouse button and the on-screen button can never mean two different things. The combat meter's
// drill breadcrumb is NOT registered: that is an in-panel expansion (drilled by default), not a
// page you arrived at, and popping it would make the Back button undo a layout rather than a
// journey. If that judgement is ever revisited, it is one `useBackTarget` call — the mechanism is
// not the argument.
//
// THE FORWARD BUTTON (owner, 2026-12-05, requirements/back-navigation.md) is the same arrangement in
// the other direction: `browser-forward` arrives as its own message, an in-tab trail ahead registers
// first (the Quests tab's own Forward), and App's `nav.forward` is the slot behind it: the tab the
// last Back left, as it was left. Alt+Left and Alt+Right press the same two (`altArrow`).

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { addTarget, altArrow, removeTarget, runBack, type BackDirection, type BackTarget } from './backTargets'

/** Which of the mouse's two buttons. Forward (2026-12-05) walks the trail ahead a Back leaves (navOrigin.ts). */
type Direction = BackDirection

interface BackRegistry {
  /** Register a visible affordance for one direction. Returns its unregister. */
  push: (dir: Direction, run: () => boolean) => () => void
  /** Fill one direction's "nothing on screen handled it" slot. Returns a reset. */
  setFallback: (dir: Direction, run: () => boolean) => () => void
}

const NOOP_REGISTRY: BackRegistry = {
  push: () => () => undefined,
  setFallback: () => () => undefined
}

/**
 * Defaulted to a no-op registry rather than `null`, so a component that renders outside the
 * provider (a unit harness, a future second renderer entry) is inert instead of throwing. The
 * mouse button simply does nothing there, which is exactly what it did before this existed.
 */
const BackContext = createContext<BackRegistry>(NOOP_REGISTRY)

const NOTHING = (): boolean => false

/** How close an app-command may follow a key press of the same step and still be that press. */
const KEY_ECHO_MS = 300


/**
 * Hosts the registry and owns the ONE subscription to each button.
 *
 * The subscriptions are MOUNT-ONLY and read the stacks through a ref: the set of registered targets
 * changes on every drill open, and a subscription that tore itself down and re-registered each
 * time would be re-entering the preload bridge for no reason (the same argument that keeps
 * `linkTo` memoized in appRouting.ts).
 */
export function AppBackProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const stacks = useRef<Record<Direction, BackTarget[]>>({ back: [], forward: [] })
  const nextId = useRef(0)
  const fallbacks = useRef<Record<Direction, () => boolean>>({ back: NOTHING, forward: NOTHING })

  const push = useCallback((dir: Direction, run: () => boolean): (() => void) => {
    const id = ++nextId.current
    stacks.current[dir] = addTarget(stacks.current[dir], { id, run })
    return () => {
      stacks.current[dir] = removeTarget(stacks.current[dir], id)
    }
  }, [])

  const setFallback = useCallback((dir: Direction, run: () => boolean): (() => void) => {
    fallbacks.current[dir] = run
    return () => {
      fallbacks.current[dir] = NOTHING
    }
  }, [])

  useEffect(() => {
    const run = (dir: Direction): void => void runBack(stacks.current[dir], () => fallbacks.current[dir]())
    // A key press and an app-command for the same step close together are one press (a keyboard whose
    // driver also raises the browser command must not step twice).
    let keyAt = { dir: 'back' as Direction, at: -Infinity }
    const fromButton = (dir: Direction) => (): void => {
      if (keyAt.dir === dir && performance.now() - keyAt.at < KEY_ECHO_MS) return
      run(dir)
    }
    const offBack = window.eq.onAppBack(fromButton('back'))
    const offForward = window.eq.onAppForward(fromButton('forward'))
    const onKey = (e: KeyboardEvent): void => {
      const dir = altArrow(e)
      if (dir === null) return
      e.preventDefault()
      keyAt = { dir, at: performance.now() }
      run(dir)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      offBack()
      offForward()
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // A stable value: both members are `useCallback`s with no dependencies, so every consumer's
  // registration effect runs exactly once per mount rather than once per render of this provider.
  const registry = useMemo<BackRegistry>(() => ({ push, setFallback }), [push, setFallback])
  return <BackContext.Provider value={registry}>{children}</BackContext.Provider>
}

/** Register `run` for one direction for as long as the caller is on screen, through a ref. */
function useTarget(dir: Direction, run: () => boolean): void {
  const { push } = useContext(BackContext)
  const latest = useRef(run)
  useEffect(() => {
    latest.current = run
  })
  useEffect(() => push(dir, () => latest.current()), [push, dir])
}

/** Fill one direction's app-level slot, through a ref. */
function useFallback(dir: Direction, run: () => boolean): void {
  const { setFallback } = useContext(BackContext)
  const latest = useRef(run)
  useEffect(() => {
    latest.current = run
  })
  useEffect(() => setFallback(dir, () => latest.current()), [setFallback, dir])
}

/**
 * Register the Back affordance this component is rendering, for as long as it is on screen.
 *
 * `run` is read through a ref so the registration survives a re-render with a fresh closure —
 * otherwise every keystroke in a drill would churn the stack and reorder it.
 */
export function useBackTarget(run: () => boolean): void {
  useTarget('back', run)
}

/** The same for the mouse's Forward button: an in-tab trail ahead (the Quests tab's) is walked first. */
export function useForwardTarget(run: () => boolean): void {
  useTarget('forward', run)
}

/**
 * Declare the app-level answer — what Back means when nothing on screen claimed it. One caller
 * (App, handing in the JOS-43 `nav.back`), and it is a SLOT rather than a stack entry on purpose:
 * see the header.
 */
export function useBackFallback(run: () => boolean): void {
  useFallback('back', run)
}

/** What Forward means when nothing on screen claimed it: App's `nav.forward`, the trail ahead. */
export function useForwardFallback(run: () => boolean): void {
  useFallback('forward', run)
}
