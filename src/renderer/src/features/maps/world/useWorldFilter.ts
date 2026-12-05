// maps/world/useWorldFilter.ts — the World map's filters over the plan's steps (shared/worldMap/filters.ts):
// the steps kept, their counts per zone, and the zones set aside. The search is deferred so typing stays
// smooth; the zone level bands are read only while a level range is set.

import { useDeferredValue, useMemo } from 'react'
import { metVersion } from '@shared/metInLog'
import { filterWorld, worldBandsByStem, worldKindsPresent, type WorldFilter, type WorldFiltered } from '@shared/worldMap/filters'
import type { WishHere } from '@shared/worldMap/layers'
import { worldStepCounts, type WorldStepKind } from '@shared/worldMap/steps'
import { useTravelEra } from '../useMapData'
import { zoneBands } from '../zoneBands'
import type { WorldData } from './useWorldData'

export interface WorldFilterView extends WorldFiltered {
  /** open and ready steps per zone, kept by the filters (what a bubble counts) */
  counts: Map<string, { n: number; ready: number }>
  /** the same over every open step (the layout: bubbles keep their size and spot while filtering) */
  all: Map<string, { n: number; ready: number }>
  /** the step kinds the plan has */
  kinds: WorldStepKind[]
}

export function useWorldFilter(d: WorldData, filter: WorldFilter, wish: ReadonlyMap<string, readonly WishHere[]> | undefined): WorldFilterView {
  const q = useDeferredValue(filter.q)
  const eraOnly = useTravelEra()
  const met = metVersion()
  const ranged = filter.lo !== null || filter.hi !== null
  const bands = useMemo(
    () => (ranged ? worldBandsByStem(zoneBands(eraOnly)) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `met` keys zoneBands' cache of era verdicts
    [ranged, eraOnly, met]
  )
  const f = useMemo(() => ({ ...filter, q }), [filter, q])
  const out = useMemo(
    () => filterWorld(d.steps, f, { plan: d.plan, questName: d.questName, zones: d.net.zones, ...(bands === undefined ? {} : { bands }), ...(wish === undefined ? {} : { wish }) }),
    [d.steps, d.plan, d.questName, d.net, f, bands, wish]
  )
  const counts = useMemo(() => worldStepCounts(out.steps), [out.steps])
  const all = useMemo(() => worldStepCounts(d.steps), [d.steps])
  const kinds = useMemo(() => worldKindsPresent(d.steps), [d.steps])
  return { ...out, counts, all, kinds }
}
