// shared/worldMap/panel.ts — the World map's side panel rows, render-ready (the no-munging law): the
// route's stops with their steps and the walk between, a zone's neighbours with their counts, the nearest
// zones further on with something ready, the start picker's list. Pure.

import type { LinkKind, WorldNet } from './net'
import { hopPath, hopsFrom, type Route } from './route'
import type { WorldStep } from './steps'

type Counts = ReadonlyMap<string, { n: number; ready: number }>

export interface StopRow {
  no: number
  zone: string
  name: string
  steps: WorldStep[]
  /** how many of them waited on an earlier stop (or on a step done here first) */
  unlocked: number
  /** the walk from the last stop: zone lines crossed and the zones passed on the way (names) */
  hops: number
  via: string[]
}

export function worldStopRows(route: Route, steps: readonly WorldStep[], net: WorldNet): StopRow[] {
  const byKey = new Map(steps.map((s) => [s.key, s]))
  const name = (z: string): string => net.byId.get(z)?.name ?? z
  return route.stops.map((st, i) => ({
    no: i + 1,
    zone: st.zone,
    name: name(st.zone),
    steps: st.steps.flatMap((k) => {
      const s = byKey.get(k)
      return s === undefined ? [] : [s]
    }),
    unlocked: st.steps.filter((k) => route.unlockedBy.has(k)).length,
    hops: st.via === null ? 0 : st.via.length - 1,
    via: st.via === null ? [] : st.via.slice(1, -1).map(name)
  }))
}

export interface NeighbourRow {
  id: string
  name: string
  kind: LinkKind
  n: number
  ready: number
}

/** The zones one zone line away, busiest first, then by name. */
export function worldNeighbours(net: WorldNet, zone: string, counts: Counts): NeighbourRow[] {
  const seen = new Map<string, LinkKind>()
  for (const l of net.links) {
    if (l.a === zone) seen.set(l.b, l.kind)
    else if (l.b === zone) seen.set(l.a, l.kind)
  }
  return [...seen]
    .map(([id, kind]) => ({ id, name: net.byId.get(id)?.name ?? id, kind, n: counts.get(id)?.n ?? 0, ready: counts.get(id)?.ready ?? 0 }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
}

export interface FurtherRow {
  id: string
  name: string
  n: number
  ready: number
  hops: number
  /** the first zone on the way */
  via: string
}

/** The nearest zones two or more zone lines away with something ready, at most `max`. */
export function worldFurther(net: WorldNet, zone: string, counts: Counts, o: { open: (z: string) => boolean; max?: number }): FurtherRow[] {
  const hops = hopsFrom(zone, net.adj, o.open)
  return [...hops]
    .filter(([id, h]) => h > 1 && (counts.get(id)?.ready ?? 0) > 0)
    .sort((a, b) => a[1] - b[1] || (net.byId.get(a[0])?.name ?? '').localeCompare(net.byId.get(b[0])?.name ?? ''))
    .slice(0, o.max ?? 5)
    .map(([id, h]) => {
      const path = hopPath(zone, id, net.adj, o.open) ?? [zone, id]
      return { id, name: net.byId.get(id)?.name ?? id, n: counts.get(id)?.n ?? 0, ready: counts.get(id)?.ready ?? 0, hops: h, via: net.byId.get(path[1])?.name ?? path[1] }
    })
}

/** The start picker: every drawn zone A to Z, with how many steps are ready there. */
export function worldStartOptions(net: WorldNet, counts: Counts): { id: string; name: string; ready: number }[] {
  return net.zones.map((z) => ({ id: z.id, name: z.name, ready: counts.get(z.id)?.ready ?? 0 })).sort((a, b) => a.name.localeCompare(b.name))
}

/** The plan's totals: open steps, ready now, zones with steps. */
export function worldTotals(steps: readonly WorldStep[]): { open: number; ready: number; zones: number } {
  return { open: steps.length, ready: steps.filter((s) => s.ready).length, zones: new Set(steps.flatMap((s) => (s.zone === null ? [] : [s.zone]))).size }
}
