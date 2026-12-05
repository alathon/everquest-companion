// The World map's route builder (shared/worldMap/route.ts, plan D6) over a small made-up net:
//
//   A - B - C - D        E is closed (out of era); X sits behind E only.
//       |       |
//       F ----- G - E - X
//
// Every link a walk (cost 1).

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRoute, hopPath, hopsFrom, type RouteMode, type RouteStep } from '../src/shared/worldMap/route'
import type { WorldHop } from '../src/shared/worldMap/net'
import { PORT_COST, type PortHop } from '../src/shared/worldMap/routePorts'
import { stopTravel } from '../src/shared/worldMap/panel'
import { routeDrawing } from '../src/shared/worldMap/scene'

const PAIRS: readonly [string, string][] = [['A', 'B'], ['B', 'C'], ['C', 'D'], ['B', 'F'], ['F', 'G'], ['D', 'G'], ['G', 'E'], ['E', 'X']]
function net(oneWay: readonly [string, string][] = []): Map<string, WorldHop[]> {
  const adj = new Map<string, WorldHop[]>()
  const add = (a: string, b: string): void => adj.set(a, [...(adj.get(a) ?? []), { to: b, kind: 'w', cost: 1 }])
  for (const [a, b] of PAIRS) {
    add(a, b)
    add(b, a)
  }
  for (const [a, b] of oneWay) add(a, b)
  return adj
}
const open = (z: string): boolean => z !== 'E'
const step = (key: string, zone: string | null, blockers: string[] = [], hard = false): RouteStep => ({ key, zone, blockers, hard })
const route = (steps: RouteStep[], start = 'A', mode: RouteMode = 'short', adj = net()) => buildRoute({ steps, adj, start, mode, open })

test('ready steps where you stand are done first, cascades included, as stop 1', () => {
  const r = route([step('a1', 'A'), step('a2', 'A', ['a1']), step('c1', 'C')])
  assert.equal(r.stops[0].zone, 'A')
  assert.deepEqual(r.stops[0].steps, ['a1', 'a2'])
  assert.equal(r.stops[0].via, null)
  assert.equal(r.unlockedBy.get('a2'), 1, 'the second waited on the first, at the same stop')
})

test('a zone passed with something ready becomes a stop on the way', () => {
  const r = route([step('d1', 'D'), step('b1', 'B')], 'A', 'near')
  assert.deepEqual(r.stops.map((s) => s.zone), ['B', 'D'])
  assert.deepEqual(r.stops[1].via, ['B', 'C', 'D'])
  assert.equal(r.hops, 3)
})

test('a step waiting on another zone`s step is unlocked by that stop; a hard step never routes', () => {
  const r = route([step('g1', 'G', ['c1']), step('c1', 'C'), step('h1', 'B', [], true)])
  assert.equal(r.at.get('c1'), 1)
  assert.equal(r.unlockedBy.get('g1'), r.at.get('c1'))
  assert.ok(r.at.has('g1'))
  assert.ok(!r.at.has('h1'), 'a standing not met is never cleared by walking')
})

test('closed zones are never entered, so what lies only behind them is left', () => {
  const r = route([step('x1', 'X'), step('e1', 'E'), step('g1', 'G')])
  assert.ok(!r.at.has('x1') && !r.at.has('e1'))
  assert.ok(r.at.has('g1'))
})

test('a one-way door is taken only its own way', () => {
  // X can reach A directly (one-way), A cannot reach X that way: with E closed, X is still unreachable from A.
  const adj = net([['X', 'A']])
  assert.equal(hopsFrom('A', adj, open).get('X'), undefined)
  assert.equal(hopsFrom('X', adj, () => true).get('A'), 1)
  assert.deepEqual(hopPath('A', 'D', adj, open), ['A', 'B', 'C', 'D'])
})

test('every order does every doable step; Fewest hops is never longer than Nearest next', () => {
  const steps = [step('d1', 'D'), step('f1', 'F'), step('c1', 'C'), step('g1', 'G', ['d1']), step('b1', 'B', ['g1'])]
  const near = route(steps, 'A', 'near')
  const gain = route(steps, 'A', 'gain')
  const short = route(steps, 'A', 'short')
  for (const r of [near, gain, short]) assert.equal(r.done, 5)
  assert.ok(short.hops <= near.hops, `${String(short.hops)} <= ${String(near.hops)}`)
})

test('steps with no zone are never routed, and an empty plan is an empty route', () => {
  assert.equal(route([step('n1', null)]).stops.length, 0)
  assert.equal(route([]).done, 0)
})

// PORTS (owner 2026-12-04, K1): a hop from any zone to the port's landing at PORT_COST.
const ring = (to: string, spell = `Ring of ${to}`): PortHop => ({ to, cost: PORT_COST, port: { spell, how: 'ritual', mark: 'D', to, group: false } })

test('a port replaces a long walk: the leg is kept, counted, and nothing is passed on the way', () => {
  // A to D walks A-B-C-D (3 hops); a ritual to D costs 2.
  const steps = [step('d1', 'D'), step('c1', 'C', ['d1'])]
  const walk = route(steps, 'A', 'near')
  assert.deepEqual(walk.stops[0].via, ['A', 'B', 'C', 'D'])
  assert.equal(walk.ports, 0)
  assert.equal(walk.stops[0].legs, undefined, 'no ports given: no legs')
  const r = buildRoute({ steps, adj: net(), start: 'A', mode: 'near', open, ports: [ring('D')] })
  assert.deepEqual(r.stops[0].via, ['A', 'D'], 'ported straight there')
  assert.equal(r.stops[0].legs?.[0]?.spell, 'Ring of D')
  assert.equal(r.ports, 1)
  assert.equal(r.done, 2)
  assert.deepEqual(r.stops[1].legs, [null], 'then walked to C')
})

test('a walk of two hops or fewer stays a walk; a closed landing is never ported to', () => {
  const r = buildRoute({ steps: [step('c1', 'C')], adj: net(), start: 'A', mode: 'near', open, ports: [ring('C')] })
  assert.deepEqual(r.stops[0].via, ['A', 'B', 'C'])
  assert.deepEqual(r.stops[0].legs, [null, null])
  assert.equal(r.ports, 0)
  const x = buildRoute({ steps: [step('x1', 'X')], adj: net(), start: 'A', mode: 'short', open, ports: [ring('E')] })
  assert.ok(!x.at.has('x1'), 'E is closed: a port does not open what lies behind it')
})

test('a port reaches what no walk does, in every order', () => {
  // X lies behind closed E; a port lands in X, and one lands in B to come back (X has no open walk out).
  for (const mode of ['short', 'near', 'gain'] as const) {
    const r = buildRoute({ steps: [step('x1', 'X'), step('g1', 'G')], adj: net(), start: 'A', mode, open, ports: [ring('X'), ring('B')] })
    assert.ok(r.at.has('x1') && r.at.has('g1'), mode)
    assert.ok(r.ports >= 1, mode)
  }
})

test('the stop list words a port leg the owner`s way; the drawing breaks the walk at it', () => {
  const name = (z: string): string => ({ D: 'Dee', C: 'Cee', B: 'Bee', A: 'Ay' })[z] ?? z
  const port = ring('D', 'Ring of Lavastorm').port
  assert.equal(stopTravel({ zone: 'D', steps: [], via: ['A', 'D'], legs: [port] }, name), 'Port: Ring of Lavastorm (ritual) to Dee')
  assert.equal(stopTravel({ zone: 'B', steps: [], via: ['D', 'C', 'B'], legs: [null, null] }, name), '2 hops via Cee')
  assert.equal(stopTravel({ zone: 'C', steps: [], via: ['A', 'D', 'C'], legs: [port, null] }, name), 'Port: Ring of Lavastorm (ritual) to Dee, then 1 hop')
  assert.equal(stopTravel({ zone: 'C', steps: [], via: ['A', 'B', 'C'] }, name), '2 hops via Bee', 'no legs: all walks')
  assert.equal(stopTravel({ zone: 'A', steps: [], via: null }, name), '')
  const pos = { A: { x: 0, y: 0, r: 5 }, B: { x: 10, y: 0, r: 5 }, C: { x: 20, y: 0, r: 5 }, D: { x: 30, y: 0, r: 5 } }
  const drawn = routeDrawing(
    [
      { zone: 'A', steps: ['a'], via: null },
      { zone: 'D', steps: ['d'], via: ['A', 'D'], legs: [port] },
      { zone: 'B', steps: ['b'], via: ['D', 'C', 'B'], legs: [null, null] }
    ],
    pos,
    name
  )
  assert.equal(drawn.d, 'M0.0 0.0M30.0 0.0L20.0 0.0L10.0 0.0', 'the walk path picks up at the landing')
  assert.equal(drawn.ports.length, 1)
  assert.equal(drawn.ports[0].mark, 'D')
  assert.equal(drawn.ports[0].title, 'Port: Ring of Lavastorm (ritual) to Dee')
  assert.equal(routeDrawing([{ zone: 'A', steps: [], via: null }, { zone: 'C', steps: [], via: ['A', 'B', 'C'] }], pos, name).d, 'M0.0 0.0L10.0 0.0L20.0 0.0', 'without ports: one path, as before')
})
