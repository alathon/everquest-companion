// shared/quests/questOverlayView.ts — the quest overlay's two switches over the rows the main window
// wrote (plan D30: "they can sort by what's next, or, what's closest zone, and have a ready (like if
// there is a gold or faction or item needed it won't show it if you don't have that thing)"). Pure;
// the overlay draws what this returns (eqc/no-domain-munging).
//
//   Next          one list in the plan's order (questOpenSteps: ready first, do-first columns first)
//   Closest zone  zone groups: the player's zone first, then by how many zones away where the map
//                 files connect them (`hops`), then the rest by zone name; a step with no zone last
//   Ready         on (the default since 2026-12-02), a step is hidden while it lacks something the app KNOWS is missing (an item not
//                 held at its count, a standing not reached, a sub-quest not done). Coin and a
//                 standing with no faction export cannot be judged: such a step stays, marked "?"
//                 (`questStepReady(lacks, false)`). A step ticked from the overlay stays too.

import { caredHurts, marksLoud, type QuestNodeMarks } from './questMarks'
import type { QuestOverlayRow } from './questOverlay'
import { questStepReady } from './questReady'

export type QuestOverlaySort = 'next' | 'zone'

export interface QuestOverlayGroup {
  /** absent: the Next list (no header), or the steps with no zone */
  zone?: string
  /** the header: "West Freeport · here", "East Commonlands · 1 zone away", "No fixed zone"; '' for Next */
  label: string
  rows: QuestOverlayRow[]
}

export interface QuestOverlayView {
  groups: QuestOverlayGroup[]
  /** rows the Ready switch hid */
  hidden: number
  /** rows shown */
  shown: number
  /** open steps in the plan, Ready aside (the header's count) */
  open: number
}

const fold = (z: string | undefined): string => (z ?? '').trim().toLowerCase()

/** Shown under Ready: nothing known to be missing (an unknown alone does not hide it). */
export function questOverlayRowReady(row: Pick<QuestOverlayRow, 'state' | 'lacks'>): boolean {
  return row.state === 'done' || questStepReady(row.lacks, false)
}

/** The row's own "?": something it needs cannot be judged (coin; a standing with no faction export)
 *  that no needs icon already shows as its "?" diamond. */
export const questOverlayRowUnknown = (row: Pick<QuestOverlayRow, 'lacks' | 'marks'>): boolean =>
  row.lacks.some((l) => l.unknown === true && (l.kind !== 'standing' || row.marks.needs.length === 0))

/** How many things the row is known to lack (the "lacks N" tag; unknowns are the "?"). */
export const questOverlayMissing = (row: Pick<QuestOverlayRow, 'lacks'>): number => row.lacks.filter((l) => l.unknown !== true).length

/** The loud stripe down a row's left: a danger (dashed) beats a faction lowered (solid); else none. */
export function questOverlayStripe(marks: QuestNodeMarks): 'danger' | 'hurts' | null {
  if (!marksLoud(marks)) return null
  if (marks.danger !== undefined) return 'danger'
  return caredHurts(marks).length > 0 ? 'hurts' : null
}

/** How far a zone is, for the sort: here 0, else its hops, else after every known distance. */
function distance(rows: readonly QuestOverlayRow[], zone: string | undefined, here: string | undefined): number {
  if (zone === undefined) return Number.POSITIVE_INFINITY
  if (here !== undefined && fold(zone) === fold(here)) return 0
  const hops = rows.find((r) => r.hops !== undefined)?.hops
  return hops ?? Number.MAX_SAFE_INTEGER
}

function groupLabel(zone: string | undefined, d: number): string {
  if (zone === undefined) return 'No fixed zone'
  if (d === 0) return `${zone} · here`
  if (d === Number.MAX_SAFE_INTEGER) return zone
  return `${zone} · ${String(d)} ${d === 1 ? 'zone' : 'zones'} away`
}

/** Done rows sink to the end of their list; the rest keep the order they came in. */
const doneLast = (rows: readonly QuestOverlayRow[]): QuestOverlayRow[] => [...rows.filter((r) => r.state !== 'done'), ...rows.filter((r) => r.state === 'done')]

function zoneGroups(rows: readonly QuestOverlayRow[], here: string | undefined): QuestOverlayGroup[] {
  const by = new Map<string, QuestOverlayRow[]>()
  for (const r of rows) {
    const k = fold(r.zone)
    const list = by.get(k)
    if (list) list.push(r)
    else by.set(k, [r])
  }
  return [...by.values()]
    .map((list) => {
      const zone = list[0]?.zone
      const d = distance(list, zone, here)
      return { zone, d, rows: doneLast(list) }
    })
    .sort((a, b) => a.d - b.d || (a.zone ?? '').localeCompare(b.zone ?? ''))
    .map(({ zone, d, rows: list }) => ({ ...(zone === undefined ? {} : { zone }), label: groupLabel(zone, d), rows: list }))
}

/** The rows as the overlay draws them under its two switches; `here` is the player's zone. */
export function questOverlayView(rows: readonly QuestOverlayRow[], o: { sort: QuestOverlaySort; ready: boolean; here?: string }): QuestOverlayView {
  const kept = o.ready ? rows.filter(questOverlayRowReady) : [...rows]
  const hidden = rows.length - kept.length
  const groups = o.sort === 'zone' ? zoneGroups(kept, o.here) : kept.length === 0 ? [] : [{ label: '', rows: doneLast(kept) }]
  return { groups, hidden, shown: kept.length, open: rows.filter((r) => r.state !== 'done').length }
}

/** The footer line under the list: "7 more not ready", or ''. */
export function questOverlayHiddenText(hidden: number): string {
  return hidden > 0 ? `${String(hidden)} more not ready` : ''
}

/** The title bar's count: "23 to do", or "11 of 23" while Ready hides some; absent with none open. */
export function questOverlayTail(v: Pick<QuestOverlayView, 'open' | 'shown' | 'hidden'>, ready: boolean): string | undefined {
  if (v.open === 0) return undefined
  return ready && v.hidden > 0 ? `${String(v.open - v.hidden)} of ${String(v.open)}` : `${String(v.open)} to do`
}

/** The stored sort, rebuilt rather than trusted (absent: Next). */
export function readQuestOverlaySort(v: unknown): QuestOverlaySort {
  return v === 'zone' ? 'zone' : 'next'
}

export interface QuestOverlayKnobs {
  sort: QuestOverlaySort
  /** hide steps that lack something known */
  ready: boolean
  /** the current step and the next two only */
  focus: boolean
  /** the Status section: the newest quest item events */
  status: boolean
}

/** The overlay's stored switches with their defaults: Next; Ready ON (owner, 2026-12-02, "as in
 *  available to get, sure"); Focus off ("Show all by default"); Status on (the section "which the
 *  player can enable/disable"; it is silent and small). A stored pick stands. */
export function readQuestOverlayKnobs(raw: { sort?: unknown; ready?: unknown; focus?: unknown; status?: unknown } | undefined): QuestOverlayKnobs {
  return { sort: readQuestOverlaySort(raw?.sort), ready: raw?.ready !== false, focus: raw?.focus === true, status: raw?.status !== false }
}

/** The line the body shows when it has no row to draw; '' when it has rows. */
export function questOverlayEmptyText(p: { loaded: boolean; noCharacter?: boolean; plan: number; rows: number; shown: number }): string {
  if (p.noCharacter === true) return 'No character yet. Play with logging on and this fills in.'
  if (!p.loaded) return 'Loading your quests…'
  if (p.plan === 0) return 'Add quests to your plan in the Quests tab.'
  if (p.rows === 0) return 'Everything in your plan is done.'
  return p.shown === 0 ? 'Nothing ready right now.' : ''
}
