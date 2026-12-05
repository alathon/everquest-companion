// maps/world/worldPlanPark.ts — the Quests plan page's "World map" asks for the plan on the map (plan D2,
// D13): the Plan quests layer is off by default, so that door leaves this one-shot ask and the World view
// turns the layer on as it mounts.
//
// A sessionStorage key, not a shared module: a module both lazy chunks (Quests and the World map) imported
// would become a chunk of its own and add its name to the boot entry's chunk map. The plan page writes the
// key itself (QuestPlanPage.tsx `WORLD_PLAN_ASK`, the same text; tests/worldMapPrefs pins the pair).

export const WORLD_PLAN_ASK = 'eq.maps.world.plan-ask'

/** The parked ask, handed over once. */
export function takeWorldPlan(): boolean {
  try {
    const asked = sessionStorage.getItem(WORLD_PLAN_ASK) !== null
    sessionStorage.removeItem(WORLD_PLAN_ASK)
    return asked
  } catch {
    return false
  }
}
