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
