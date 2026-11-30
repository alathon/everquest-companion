// shared/progressionFloors.ts — WHERE EACH CAPPED COLUMN GROUP OF `progression` STOPS BEING WHOLE
// (audit, 2026-11-29). `windowStart` is ONE floor: the latest first stamp of every group a cap cut.
// One column's cap then condemned the rest: the coin column's 20,000 rows set Oct 13 on the owner's
// log while experience, kills and zones reached back to Aug 12, so every ding before it was refused
// as clipped and every range before it carried the "analytics window" warning. A reader now asks
// for the floor of the group it actually reads (`floorOf`).
//
// WHERE A FLOOR COMES FROM: the snapshot's own `floors`, which the archive merge writes (the later
// of each side's: a side cut after the other leaves a hole). The engine publishes only `windowStart`,
// so the merge infers each side's: nothing cut (windowStart 0) is floor 0; a group shorter than its
// cap was never cut, floor 0; a group at its cap may have been, floor = its first stamp. A snapshot
// with no `floors` (the engine's own, the switch off) holds every group to `windowStart`, as before.
//
// Zero-import (one type).

import type { ProgressionSnap } from './progressionTypes'

export type FloorGroup = 'exp' | 'kill' | 'witness' | 'loot' | 'zone' | 'offline' | 'coin'
export type ProgressionFloors = Partial<Record<FloorGroup, number>>

/** Each group's timestamp column and the engine's cap on it (`progression.rs`). */
export const FLOOR_COLUMNS: Readonly<Record<FloorGroup, { col: keyof ProgressionSnap; cap: number }>> = {
  exp: { col: 'expTs', cap: 40_000 },
  kill: { col: 'killTs', cap: 40_000 },
  witness: { col: 'witnessTs', cap: 20_000 },
  loot: { col: 'lootTs', cap: 20_000 },
  zone: { col: 'zoneStart', cap: 4_000 },
  offline: { col: 'offlineStart', cap: 4_000 },
  coin: { col: 'coinTs', cap: 20_000 }
}

export const FLOOR_GROUPS = Object.keys(FLOOR_COLUMNS) as FloorGroup[]

type FloorSource = Pick<ProgressionSnap, 'windowStart'> & { floors?: ProgressionFloors } & Partial<Record<keyof ProgressionSnap, unknown>>

/** The instant before which `group` is no longer whole; 0 while it is whole. A snapshot that states
 *  no floors (the engine's own) is held to its one `windowStart` for every group. */
export function floorOf(snap: FloorSource, group: FloorGroup): number {
  const stated = snap.floors?.[group]
  return typeof stated === 'number' ? stated : Math.max(0, snap.windowStart)
}

/** A side's floor for `group` as the merge reads it: stated, else inferred from the column against
 *  the engine's cap (a group short of its cap was never cut; one at it starts at its first stamp). */
function sideFloor(snap: FloorSource, group: FloorGroup): number {
  const stated = snap.floors?.[group]
  if (typeof stated === 'number') return stated
  if (snap.windowStart <= 0) return 0
  const { col, cap } = FLOOR_COLUMNS[group]
  const ts = snap[col]
  if (!Array.isArray(ts) || ts.length < cap) return 0
  return Math.min(snap.windowStart, Number(ts[0] ?? snap.windowStart))
}

/** The latest floor of several groups: where a reading that uses all of them becomes whole. */
export function floorOfAll(snap: FloorSource, groups: readonly FloorGroup[]): number {
  return Math.max(0, ...groups.map((g) => floorOf(snap, g)))
}

/** Every group's floor for a join of `older` then `newer`, the later of the two sides' (a side cut
 *  after the other leaves a hole); undefined while nothing is cut, so the join keeps the shape of
 *  one fold of the whole log. */
export function joinedFloors(older: FloorSource, newer: FloorSource): ProgressionFloors | undefined {
  if (older.windowStart <= 0 && newer.windowStart <= 0 && older.floors === undefined && newer.floors === undefined) return undefined
  const out: ProgressionFloors = {}
  for (const g of FLOOR_GROUPS) out[g] = Math.max(sideFloor(older, g), sideFloor(newer, g))
  return out
}
