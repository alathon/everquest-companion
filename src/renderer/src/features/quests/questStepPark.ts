// quests/questStepPark.ts — a ONE-SHOT "open the plan at this step" ask from another tab (a step on the
// Maps tab's World map; owner 2026-12-04: "have links to go to/from this map view"). `appRouting.openQuestStep`
// parks the step's graph node key here and switches tabs; the Quests view takes it once as it mounts, opens
// the plan and that step's panel. Session-lifetime and one slot, like `maps/mapFocus.ts`.

let pending: string | null = null

export function parkQuestStep(key: string): void {
  pending = key
}

/** The parked step key, handed over once. */
export function takeQuestStep(): string | null {
  const key = pending
  pending = null
  return key
}
