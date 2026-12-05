// maps/world/useWorldData.ts — what the World map draws, from the app's own readers (plan D4, D5): the
// plan's graph exactly as the Quests tab's plan page builds it (the tab's data, the progress seam, the
// evidence, `useRouteGraph`: held items, standings, ticks, spawns), its open steps with the overlay's
// Ready (shared/worldMap/steps.ts), the zone graph main builds from the map packs (`useZoneGraph`, one
// fetch per window), where the character stands and where it is bound (the `character` module's zone and bind),
// and which items it holds (the Quests tab's held count, for the item port layers' owned marks).

import { useMemo } from 'react'
import type { CharacterSnap } from '@shared/types'
import { zoneEntryFor, zoneShortName } from '@shared/zones'
import { zoneInEra } from '@shared/zoneTravel'
import { worldNet, type WorldNet } from '@shared/worldMap/net'
import { worldSteps, type WorldStep } from '@shared/worldMap/steps'
import { questCountKey } from '@shared/quests/questEvidence'
import { useModule } from '../../../lib/useModule'
import { useDontCareFactions } from '../../factions/useDontCareFactions'
import { useQuestData } from '../../quests/questData'
import { useRouteGraph } from '../../quests/questGraphHooks'
import type { QuestRoute } from '../../quests/questHistory'
import { useQuestTabProgress } from '../../quests/questProgressSeam'
import { useZoneGraph } from '../useZoneTravel'

const PLAN_ROUTE: QuestRoute = { kind: 'plan' }
const NO_PAGE_STATE: Readonly<Record<string, unknown>> = {}
const NO_STEPS: readonly WorldStep[] = []
const NO_PLAN: readonly string[] = []

/** The bind the log saw (engine `character.rs`; owner 2026-12-04, M3), placed on the map. */
export interface WorldBind {
  /** its zone as a map stem; null when the bind came before the log's first zone line, or the zone is unknown */
  zone: string | null
  /** the zone's name to print, null when the log had named none */
  name: string | null
  /** the bind line's LOG time */
  ts: number
}

export interface WorldData {
  net: WorldNet
  /** the zone graph has arrived (no map files: zones, no links, no route) */
  linked: boolean
  steps: readonly WorldStep[]
  /** plan pages in order, and their names */
  plan: readonly string[]
  questName: (page: string) => string
  /** the log's zone as a map stem, null until it says one or when it cannot be placed */
  here: string | null
  /** where the character is bound, null until the log shows a bind */
  bind: WorldBind | null
  /** the character holds this item (by name): the Quests tab's held count */
  owned: (item: string) => boolean
  loading: boolean
}

export function useWorldData(): WorldData {
  const data = useQuestData()
  const prog = useQuestTabProgress(data)
  const rg = useRouteGraph(PLAN_ROUTE, data, prog, NO_PAGE_STATE)
  const ignored = useDontCareFactions().keys
  const graph = useZoneGraph()
  const who = useModule<CharacterSnap>('character')
  const zone = who?.zone
  const [bindZone, bindTs] = [who?.bind?.zone, who?.bind?.ts]
  const net = useMemo(() => worldNet(graph, zoneInEra), [graph])
  const standings = prog.evidence.standings
  const steps = useMemo(() => (rg === null ? NO_STEPS : worldSteps(rg.graph, standings, data.npcs, ignored)), [rg, standings, data.npcs, ignored])
  const plan = rg?.plan ?? NO_PLAN
  const byPage = data.byPage
  const questName = useMemo(() => (page: string): string => byPage.get(page)?.name ?? page, [byPage])
  const here = zoneShortName(zone)
  const bind = useMemo((): WorldBind | null => {
    if (bindTs === undefined) return null
    const entry = zoneEntryFor(bindZone)
    return { zone: entry?.short ?? null, name: entry?.name ?? bindZone ?? null, ts: bindTs }
  }, [bindZone, bindTs])
  const held = prog.evidence.held
  const owned = useMemo(() => (item: string): boolean => (held[questCountKey(item)] ?? 0) > 0, [held])
  return { net, linked: graph !== null, steps, plan, questName, here, bind, owned, loading: data.loading || prog.loading }
}
