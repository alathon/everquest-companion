// shared/worldMap/route.ts — the World map's suggested route through the plan's open steps (plan
// 2026-12-03-quest-map.md, D6). Pure; ported from the zone-cloud proof of concept.
//
// THE RULE. Start where you stand and finish everything ready there, cascades included (a step whose
// lacks are all earlier steps done here). Then walk to the next zone; every zone ENTERED with something
// ready, target or passed on the way, is a stop where all of it gets done. A step that waits on another
// step's item waits for the stop that does that step; a step with a lack the route cannot clear (a
// standing not met) never becomes doable. Three orders:
//   short  Fewest hops: nearest-first and most-per-hop both, each improved by 2-opt and move-one over
//          the order of stops until nothing shorter turns up, the better one kept;
//   near   Nearest next;
//   gain   Most per hop: whatever unlocks is picked by most ready steps per zone line crossed.
//
// PORTS (owner 2026-12-04, K1: "sure, and with EQL any port spell you can use on all your class combination
// loadouts from the Rituals tab"). With `ports` given (routePorts.ts: the character's ritual ports and owned
// clickables), every zone also has a hop to each port's landing at the port's cost, so a long walk is
// replaced by a port when that is cheaper. A port leg enters only its landing (nothing is passed on the
// way), is kept per hop (`RouteStop.legs`), and the orders are compared by cost, not by hops.

import type { WorldHop } from './net'
import { PORT_COST, type PortHop, type RoutePort } from './routePorts'

export type RouteMode = 'short' | 'near' | 'gain'

export const ROUTE_MODES: readonly RouteMode[] = ['short', 'near', 'gain']

/** One open step as the route sees it. */
export interface RouteStep {
  key: string
  /** the zone's map stem; null = no fixed zone (never on the route) */
  zone: string | null
  /** open steps that must be done first (their items, their quests) */
  blockers: readonly string[]
  /** a lack the route cannot clear (a known standing not met): never doable on the route */
  hard: boolean
}

export interface RouteStop {
  zone: string
  /** step keys done here, in the order they become doable */
  steps: string[]
  /** the zones walked from the last stop to here, both ends included; null for the first stop at the start */
  via: string[] | null
  /** how each hop of `via` is made: legs[i] takes via[i] to via[i+1], a port or null (a walk, a dock, a
   *  portal); present only when the route had ports to take */
  legs?: (RoutePort | null)[]
}

export interface Route {
  stops: RouteStop[]
  /** step key -> its stop number (1-based) */
  at: ReadonlyMap<string, number>
  /** zone lines crossed, a port leg counted as one */
  hops: number
  /** port legs taken */
  ports: number
  done: number
  /** step key -> the stop whose steps it waited on (only for steps not doable at the start) */
  unlockedBy: ReadonlyMap<string, number>
}

export interface RouteInput {
  steps: readonly RouteStep[]
  adj: ReadonlyMap<string, readonly WorldHop[]>
  start: string
  mode: RouteMode
  /** may the route enter this zone (in era, drawn) */
  open: (zone: string) => boolean
  /** ports the route may take from any zone: a hop to the landing at its cost (routePorts.ts) */
  ports?: readonly PortHop[]
}

interface Prev {
  from: string
  /** the port taken to get here; absent for a walk */
  port?: RoutePort
}

interface Paths {
  dist: Map<string, number>
  prev: Map<string, Prev>
}

const NO_PORTS: readonly PortHop[] = []

/** Cheapest ways out of `src` (Dijkstra; a dock costs two, a port its own cost from any zone). */
function pathsFrom(src: string, inp: Pick<RouteInput, 'adj' | 'open' | 'ports'>): Paths {
  const dist = new Map<string, number>([[src, 0]])
  const prev = new Map<string, Prev>()
  const done = new Set<string>()
  const q = [src]
  const relax = (u: string, to: string, cost: number, port?: RoutePort): void => {
    if (!inp.open(to)) return
    const w = (dist.get(u) ?? 0) + cost
    const held = dist.get(to)
    if (held !== undefined && w >= held) return
    dist.set(to, w)
    prev.set(to, port === undefined ? { from: u } : { from: u, port })
    q.push(to)
  }
  while (q.length > 0) {
    q.sort((a, b) => (dist.get(a) ?? 0) - (dist.get(b) ?? 0))
    const u = q.shift()
    if (u === undefined) break
    if (done.has(u)) continue
    done.add(u)
    for (const hop of inp.adj.get(u) ?? []) relax(u, hop.to, hop.cost)
    for (const p of inp.ports ?? NO_PORTS) relax(u, p.to, p.cost, p.port)
  }
  return { dist, prev }
}

/** A way from one zone to another: the zones entered, both ends included, and how each hop is made. */
interface Way {
  zones: string[]
  legs: (RoutePort | null)[]
}

class Router {
  private readonly cache = new Map<string, Paths>()
  readonly byZone = new Map<string, RouteStep[]>()
  constructor(readonly inp: RouteInput) {
    for (const s of inp.steps) {
      if (s.zone === null || s.hard || !inp.open(s.zone)) continue
      this.byZone.set(s.zone, [...(this.byZone.get(s.zone) ?? []), s])
    }
  }

  paths(src: string): Paths {
    let p = this.cache.get(src)
    if (p === undefined) this.cache.set(src, (p = pathsFrom(src, this.inp)))
    return p
  }

  /** The way from `a` to `b`; null when `b` cannot be reached. */
  pathOf(a: string, b: string): Way | null {
    const { prev } = this.paths(a)
    const zones = [b]
    const legs: (RoutePort | null)[] = []
    let c = b
    while (c !== a) {
      const p = prev.get(c)
      if (p === undefined) return null
      zones.unshift(p.from)
      legs.unshift(p.port ?? null)
      c = p.from
    }
    return { zones, legs }
  }

  /** Do everything doable in `zone` given `done` (mutated), cascades included; the keys done, in order. */
  work(zone: string, done: Set<string>): string[] {
    const got: string[] = []
    const here = this.byZone.get(zone) ?? []
    for (;;) {
      const ready = here.filter((s) => !done.has(s.key) && s.blockers.every((b) => done.has(b)))
      if (ready.length === 0) return got
      for (const s of ready) {
        done.add(s.key)
        got.push(s.key)
      }
    }
  }

  hasReady(zone: string, done: ReadonlySet<string>): boolean {
    return (this.byZone.get(zone) ?? []).some((s) => !done.has(s.key) && s.blockers.every((b) => done.has(b)))
  }
}

interface Sim {
  stops: RouteStop[]
  at: Map<string, number>
  hops: number
  ports: number
  /** hops plus each port leg's extra cost: what the orders are compared by */
  cost: number
  done: number
}

/** Pick the next zone: nearest, or most doable per zone line ('gain'). */
function nextZone(r: Router, cur: string, done: ReadonlySet<string>, pick: 'near' | 'gain'): string | null {
  let best: { z: string; g: number } | null = null
  const { dist } = r.paths(cur)
  for (const z of [...r.byZone.keys()].sort()) {
    const d = dist.get(z)
    if (z === cur || d === undefined || !r.hasReady(z, done)) continue
    const g = pick === 'gain' ? r.work(z, new Set(done)).length / d : -d
    if (best === null || g > best.g) best = { z, g }
  }
  return best?.z ?? null
}

/** Walk an ordered list of target zones from the start, then pick up whatever unlocked late. */
function simulate(r: Router, order: readonly string[], pick: 'near' | 'gain'): Sim {
  const done = new Set<string>()
  const at = new Map<string, number>()
  const stops: RouteStop[] = []
  const porting = (r.inp.ports?.length ?? 0) > 0
  let cur = r.inp.start
  const tally = { hops: 0, ports: 0, cost: 0 }
  let seg = [cur]
  let legs: (RoutePort | null)[] = []
  const visit = (z: string): void => {
    const got = r.work(z, done)
    if (got.length === 0) return
    stops.push({ zone: z, steps: got, via: seg.length > 1 ? seg : null, ...(porting && seg.length > 1 ? { legs } : {}) })
    for (const k of got) at.set(k, stops.length)
    tally.hops += seg.length - 1
    seg = [z]
    legs = []
  }
  const go = (z: string): void => {
    const p = r.pathOf(cur, z)
    if (p === null) return
    for (const [i, y] of p.zones.slice(1).entries()) {
      const port = p.legs[i]
      tally.cost += port === null ? 1 : PORT_COST
      if (port !== null) tally.ports++
      seg.push(y)
      legs.push(port)
      visit(y)
    }
    cur = z
  }
  if (r.inp.open(cur)) visit(cur)
  for (const z of order) if (r.paths(cur).dist.has(z) && r.hasReady(z, done)) go(z)
  for (let g = 0; g < 200; g++) {
    const z = nextZone(r, cur, done, pick)
    if (z === null) break
    go(z)
  }
  return { stops, at, hops: tally.hops, ports: tally.ports, cost: tally.cost, done: done.size }
}

const better = (a: Sim, b: Sim): boolean => a.done > b.done || (a.done === b.done && a.cost < b.cost)

function orderOf(r: Router, s: Sim): string[] {
  return s.stops.slice(s.stops[0]?.zone === r.inp.start ? 1 : 0).map((x) => x.zone)
}

/** Every 2-opt reversal and move-one of an order, in a fixed sequence. */
function* neighbours(order: readonly string[]): Generator<string[]> {
  for (let i = 0; i < order.length - 1; i++) {
    for (let j = i + 1; j < order.length; j++) {
      yield [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]
      const moved = [...order]
      const [x] = moved.splice(i, 1)
      moved.splice(j, 0, x)
      yield moved
    }
  }
}

/** 2-opt and move-one over the order of stop zones, keeping every step the walk can do. */
function improve(r: Router, first: Sim): Sim {
  let best = first
  let evals = 0
  let again = true
  while (again && evals < 4000) {
    again = false
    for (const c of neighbours(orderOf(r, best))) {
      evals++
      const s = simulate(r, c, 'near')
      if (!better(s, best)) continue
      best = s
      again = true
      break
    }
  }
  return best
}

/** The suggested route. Steps not doable at the start carry the stop they waited on. */
export function buildRoute(inp: RouteInput): Route {
  const r = new Router(inp)
  let sim: Sim
  if (inp.mode === 'near') sim = simulate(r, [], 'near')
  else if (inp.mode === 'gain') sim = simulate(r, [], 'gain')
  else {
    const a = improve(r, simulate(r, [], 'near'))
    const b = improve(r, simulate(r, [], 'gain'))
    sim = better(b, a) ? b : a
  }
  const blockersOf = new Map(inp.steps.map((s) => [s.key, s.blockers]))
  const unlockedBy = new Map<string, number>()
  for (const [key] of sim.at) {
    const bl = blockersOf.get(key) ?? []
    if (bl.length === 0) continue
    unlockedBy.set(key, Math.max(0, ...bl.map((b) => sim.at.get(b) ?? 0)))
  }
  return { stops: sim.stops, at: sim.at, hops: sim.hops, ports: sim.ports, done: sim.done, unlockedBy }
}

/** Fewest zone lines from `start` to every zone it reaches (the panel's "N hops"). */
export function hopsFrom(start: string, adj: RouteInput['adj'], open: (z: string) => boolean): Map<string, number> {
  const out = new Map<string, number>([[start, 0]])
  const q = [start]
  for (const u of q) {
    for (const hop of adj.get(u) ?? []) {
      if (out.has(hop.to) || !open(hop.to)) continue
      out.set(hop.to, (out.get(u) ?? 0) + 1)
      q.push(hop.to)
    }
  }
  return out
}

/** The zones from `a` to `b` by fewest zone lines, both included; null when unreachable. */
export function hopPath(a: string, b: string, adj: RouteInput['adj'], open: (z: string) => boolean): string[] | null {
  const prev = new Map<string, string>()
  const seen = new Set([a])
  const q = [a]
  for (const u of q) {
    if (u === b) break
    for (const hop of adj.get(u) ?? []) {
      if (seen.has(hop.to) || !open(hop.to)) continue
      seen.add(hop.to)
      prev.set(hop.to, u)
      q.push(hop.to)
    }
  }
  if (!seen.has(b)) return null
  const out = [b]
  for (let c = b; c !== a; ) {
    const p = prev.get(c)
    if (p === undefined) return null
    out.unshift(p)
    c = p
  }
  return out
}
