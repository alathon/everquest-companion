// quests/useQuestTabState.ts — where the Quests tab stands and how it got there: the route, the
// in-tab Back / Forward trail (questHistory.ts) with each page's scroll and page state, the list's
// filters and how far it is paged.
//
// REMEMBERED THREE WAYS. The filters and the route are machine-local storage, so the tab reopens on
// the last quest after a restart; the search and the filters last the session only, a launch clears
// them ("Show not in game" kept; owner, 2026-12-05, lib/searchReset.ts). The trail, the page state
// and the scroll are kept for the session in this module, so a trip to the Maps or Mobs tab and
// back finds the tab exactly as it was left. And they ride the app's history entry a link leaves
// (the part `tab`, lib/viewHistory.ts), which wins over the session's copy on Back or Forward:
// Quests -> Factions -> a quest row there (a fresh trail here) -> Back -> Back lands on the quest
// the reader first left.

import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { QUEST_FILTERS_KEY, sanitizeQuestFilters, type QuestFilters } from '@shared/quests/questBrowse'
import { navArrive, navBack, navForward, navGo, sameRoute, sanitizeRoute, type QuestNav, type QuestRoute } from './questHistory'
import { PAGE_ROWS } from './QuestBrowse'
import { useRestored, useViewPart } from '../../lib/useViewHistory'

const ROUTE_KEY = 'eq.quests.route'

type PageState = Readonly<Record<string, unknown>>

interface Session {
  nav: QuestNav
  pageState: PageState
  scroll: number
  listScroll: number
  limit: number
}

let session: Session | null = null

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be unavailable; the value still holds for this session.
  }
}

export interface QuestTabState {
  nav: QuestNav
  filters: QuestFilters
  setFilters: (f: QuestFilters) => void
  limit: number
  setLimit: (n: number) => void
  /** the page on screen's own state (the graph's open nodes, view mode, group by zone): restored by Back / Forward */
  pageState: PageState
  patchPageState: (patch: Record<string, unknown>) => void
  go: (to: QuestRoute) => void
  /** open a page a link from another tab asked for, on a fresh trail (questHistory.ts `navArrive`) */
  arrive: (to: QuestRoute) => void
  /** false when there is nothing behind */
  back: () => boolean
  /** false when there is nothing ahead */
  forward: () => boolean
}

/** The app's one scroller, the content column (components/MainColumn.tsx). */
function scrollerOf(root: RefObject<HTMLElement | null>): HTMLElement | null {
  return root.current?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
}

/** Keeps the scroller's position as it moves, and puts back a pending one after a render. */
function useScrollMemory(root: RefObject<HTMLElement | null>, ready: boolean, first: number | null): { last: RefObject<number>; pending: RefObject<number | null> } {
  const last = useRef(0)
  const pending = useRef<number | null>(first)
  useEffect(() => {
    const el = scrollerOf(root)
    if (el === null) return
    const on = (): void => {
      last.current = el.scrollTop
    }
    el.addEventListener('scroll', on, { passive: true })
    return () => el.removeEventListener('scroll', on)
  }, [root])
  useLayoutEffect(() => {
    if (!ready || pending.current === null) return
    const el = scrollerOf(root)
    if (el !== null) el.scrollTop = pending.current
    last.current = pending.current
    pending.current = null
  })
  return { last, pending }
}

export function useQuestTabState(root: RefObject<HTMLElement | null>, ready: boolean): QuestTabState {
  // the history entry Back or Forward returned to, else the session's own copy, else storage
  const restored = useRestored<Session>('quests', 'tab')
  const [start] = useState(() => restored ?? session)
  const [nav, setNav] = useState<QuestNav>(() => start?.nav ?? { route: sanitizeRoute(readJson(ROUTE_KEY)), back: [], fwd: [] })
  const [pageState, setPageState] = useState<PageState>(() => start?.pageState ?? {})
  const [filters, setFiltersState] = useState<QuestFilters>(() => sanitizeQuestFilters(readJson(QUEST_FILTERS_KEY)))
  const [limit, setLimit] = useState(() => start?.limit ?? PAGE_ROWS)
  const { last, pending } = useScrollMemory(root, ready, start?.scroll ?? null)
  const listScroll = useRef(start?.listScroll ?? 0)
  // What the callbacks read, so their identities never change.
  const now = useRef({ nav, pageState, limit })
  useEffect(() => {
    now.current = { nav, pageState, limit }
  }, [nav, pageState, limit])
  useEffect(() => writeJson(ROUTE_KEY, nav.route), [nav.route])
  useEffect(
    () => () => {
      session = { ...now.current, scroll: last.current, listScroll: listScroll.current }
    },
    [last]
  )
  useViewPart('quests', 'tab', (): Session => ({ ...now.current, scroll: last.current, listScroll: listScroll.current }))

  const apply = useCallback(
    (next: QuestNav, state: PageState, scroll: number) => {
      now.current = { ...now.current, nav: next, pageState: state }
      setNav(next)
      setPageState(state)
      pending.current = scroll
    },
    [pending]
  )
  const go = useCallback(
    (to: QuestRoute) => {
      const cur = now.current.nav
      if (cur.route.kind === 'browse') listScroll.current = last.current
      const next = navGo(cur, to, { scroll: last.current, pageState: now.current.pageState })
      if (next !== cur) apply(next, {}, to.kind === 'browse' ? listScroll.current : 0)
    },
    [apply, last]
  )
  const arrive = useCallback(
    (to: QuestRoute) => {
      const cur = now.current.nav
      if (cur.route.kind === 'browse') listScroll.current = last.current
      const next = navArrive(cur, to)
      if (next === cur) return
      // the page already on screen keeps its state and scroll; only its trail goes
      const same = sameRoute(cur.route, to)
      apply(next, same ? now.current.pageState : {}, same ? last.current : 0)
    },
    [apply, last]
  )
  const step = useCallback(
    (dir: 'back' | 'forward'): boolean => {
      const here = { scroll: last.current, pageState: now.current.pageState }
      const r = dir === 'back' ? navBack(now.current.nav, here) : navForward(now.current.nav, here)
      if (r === null) return false
      apply(r.nav, r.restore.pageState, r.restore.scroll)
      return true
    },
    [apply, last]
  )
  const back = useCallback(() => step('back'), [step])
  const forward = useCallback(() => step('forward'), [step])
  const setFilters = useCallback((f: QuestFilters) => {
    setFiltersState(f)
    writeJson(QUEST_FILTERS_KEY, f)
  }, [])
  const patchPageState = useCallback((patch: Record<string, unknown>) => setPageState((s) => ({ ...s, ...patch })), [])
  return useMemo(
    () => ({ nav, filters, setFilters, limit, setLimit, pageState, patchPageState, go, arrive, back, forward }),
    [nav, filters, setFilters, limit, pageState, patchPageState, go, arrive, back, forward]
  )
}
