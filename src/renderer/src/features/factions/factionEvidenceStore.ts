// factions/factionEvidenceStore.ts — the window's one copy of the log's faction evidence (efficiency
// review 2026-12-03, #6).
//
// Every `useFactionData` reader used to run its own `factionsEvidence` ask: the Factions tab, the
// Overview's faction card, the Unlocks and Tradeskills tabs, and the Quests tab with its overlay feed,
// each on mount, each on the engine's activity ping, each once a minute. Every ask made main read the
// log tail back to the dump (77–272 ms, blocking main for up to 34 ms); since 2026-12-05 main answers
// from the engine's `factionLog` module and reads no log (main/factionsEvidence.ts). Here the readers
// share one report per recent window, with one ask in flight at a time:
//
//   mount          asks, unless an ask is already out or an answer landed in the last few seconds
//                  (readers mounting together, or a tab switch straight after, share it)
//   a new dump     asks again (the dump's `loadedAt` resets the window); the readers that report the
//                  same new dump after the first one share that ask
//   the live log   the `factionLog` module's cursor (a faction line or a dump receipt was folded, or
//                  the engine went live), the window's focus and a minute's tick, coalesced into one
//                  trailing ask (evidenceRefresh.ts), attached once while anyone reads, and only while
//                  the window can be seen
//
// An ask that a newer trigger overtook while it was out is not shown: its reply is dropped and one more
// ask follows, so the report is always the answer to the newest question (the old per-hook effect did
// the same by dropping the stale reply). The same report as last time keeps its identity, so the rows
// memoized on it hold. PURE of React; the bridge is structural so a test can fake it.

import type { FactionEvidenceReport } from '@shared/factionLog'
import { FACTION_LOG_MODULE } from '../../../../shared/factionLogEngine'
import { MODULE_WORLD_CHANGED, type ModuleChanged } from '../../../../shared/types'
import { EVIDENCE_QUIET_MS, trailingRefresh, type TrailingRefresh } from './evidenceRefresh'

/** The calls the store makes: the ask, and the live nudges (returns the detach). */
export interface FactionEvidenceBridge {
  factionsEvidence: (recentMinutes: number) => Promise<FactionEvidenceReport | null>
  watch: (nudge: () => void) => () => void
}

export interface FactionEvidenceStore {
  /** Watch the report for one recent window. Returns the unsubscribe. */
  subscribe: (minutes: number, onChange: () => void) => () => void
  /** The report as it stands (null before the first answer, or when main has none). Asks nothing. */
  current: (minutes: number) => FactionEvidenceReport | null
  /** A reader mounted, or the dump it reads against changed: ask, unless the answer is current. */
  wanted: (minutes: number, loadedAt: string | undefined) => void
}

interface Entry {
  report: FactionEvidenceReport | null
  subs: Set<() => void>
  inFlight: boolean
  /** a newer trigger arrived while the ask was out */
  again: boolean
  /** when the last answer landed (0 = never) */
  answeredAt: number
  /** the dump the last ask was made against; null before the first ask */
  dumpAsked: string | undefined | null
  /** the dump as the readers last reported it */
  dump: string | undefined
  refresh: TrailingRefresh | null
  detach: (() => void) | null
}

const sameReport = (a: FactionEvidenceReport | null, b: FactionEvidenceReport | null): boolean =>
  a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b)

export function createFactionEvidenceStore(
  bridge: () => FactionEvidenceBridge,
  deps: { now?: () => number; refresh?: (run: () => void) => TrailingRefresh; freshMs?: number } = {}
): FactionEvidenceStore {
  const now = deps.now ?? Date.now
  const makeRefresh = deps.refresh ?? ((run: () => void) => trailingRefresh(run))
  const freshMs = deps.freshMs ?? EVIDENCE_QUIET_MS
  const entries = new Map<number, Entry>()

  const entryFor = (minutes: number): Entry => {
    let e = entries.get(minutes)
    if (e === undefined) {
      e = { report: null, subs: new Set(), inFlight: false, again: false, answeredAt: 0, dumpAsked: null, dump: undefined, refresh: null, detach: null }
      entries.set(minutes, e)
    }
    return e
  }

  const publish = (e: Entry, next: FactionEvidenceReport | null): void => {
    const kept = sameReport(e.report, next) ? e.report : next
    if (kept === e.report) return
    e.report = kept
    for (const s of e.subs) s()
  }

  const ask = (minutes: number, e: Entry): void => {
    if (e.inFlight) {
      e.again = true
      return
    }
    e.inFlight = true
    e.dumpAsked = e.dump
    const settle = (take: () => void): void => {
      e.inFlight = false
      if (e.again) {
        // Overtaken: this reply answers an older question. Ask the newest one, if anyone still reads.
        e.again = false
        if (e.subs.size > 0) ask(minutes, e)
        return
      }
      take()
    }
    bridge()
      .factionsEvidence(minutes)
      .then(
        (r) =>
          settle(() => {
            e.answeredAt = now()
            publish(e, r)
          }),
        // A build whose handler is absent (packaged: the gate) or a read that failed — the dump alone
        // is the honest fallback, which is what a null report renders.
        () => settle(() => publish(e, null))
      )
  }

  return {
    subscribe: (minutes, onChange) => {
      const e = entryFor(minutes)
      e.subs.add(onChange)
      if (e.subs.size === 1) {
        const refresh = makeRefresh(() => ask(minutes, e))
        e.refresh = refresh
        e.detach = bridge().watch(refresh.nudge)
      }
      return () => {
        e.subs.delete(onChange)
        if (e.subs.size > 0) return
        e.refresh?.cancel()
        e.detach?.()
        e.refresh = null
        e.detach = null
      }
    },
    current: (minutes) => entries.get(minutes)?.report ?? null,
    wanted: (minutes, loadedAt) => {
      const e = entryFor(minutes)
      e.dump = loadedAt
      // a new dump resets the window: the answer in hand (or the one out) was read against the old one
      if (e.dumpAsked !== null && e.dumpAsked !== loadedAt) {
        ask(minutes, e)
        return
      }
      if (e.inFlight || (e.answeredAt > 0 && now() - e.answeredAt < freshMs)) return
      ask(minutes, e)
    }
  }
}

/** A cursor that says the evidence may have moved: the faction log's own, or another world serving. */
export function movesEvidence(c: ModuleChanged): boolean {
  return c.moduleId === FACTION_LOG_MODULE || c.moduleId === MODULE_WORLD_CHANGED
}

/** The live nudges: the faction log's cursor and the minute's tick only while the window can be seen,
 *  the focus at once. */
function watchWindow(nudge: () => void): () => void {
  const visible = (): void => {
    if (document.visibilityState === 'visible') nudge()
  }
  // The engine's own cursor for the faction lines, not every combat line: an ask follows a faction
  // line or a dump receipt, and the engine going live (every cursor is announced then).
  const off = window.eq.onModuleChanged((c) => {
    if (movesEvidence(c)) visible()
  })
  window.addEventListener('focus', nudge)
  // A quiet log still ages the recent window: re-ask once a minute so old moves drop out.
  const tick = setInterval(visible, 60_000)
  return () => {
    off()
    clearInterval(tick)
    window.removeEventListener('focus', nudge)
  }
}

/** The window's one store, built on first use (unit tests import this file with no window). */
let store: FactionEvidenceStore | null = null
export function factionEvidenceStore(): FactionEvidenceStore {
  store ??= createFactionEvidenceStore(() => ({ factionsEvidence: (m) => window.eq.factionsEvidence(m), watch: watchWindow }))
  return store
}
