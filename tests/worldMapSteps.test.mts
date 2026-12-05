// The plan's open steps as the World map reads them (shared/worldMap/steps.ts: real Ready, what each step
// waits on) and the two optional layers (shared/worldMap/layers.ts).

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import { worldLeftovers, worldStepCounts, worldSteps, worldZoneStem } from '../src/shared/worldMap/steps'
import { buildRoute } from '../src/shared/worldMap/route'
import { levelLine, worldLevels, worldWishes } from '../src/shared/worldMap/layers'
import type { MobEntry } from '../src/shared/mobTypes'
import { details, input, npcs, zimel } from './questsGraphFixtures.mts'

function graph(held: Record<string, number> = {}, standings: Record<string, string> = {}) {
  return buildQuestGraph(
    input([zimel], {
      details,
      npcs,
      inPlan: new Set([zimel.page]),
      progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] },
      evidence: { ...EMPTY_QUEST_EVIDENCE, held, standings }
    })
  )
}

test('zone names fold to map stems through the zone table, then the catalog spelling', () => {
  assert.equal(worldZoneStem('The Plane of Sky'), 'airplane')
  assert.equal(worldZoneStem('Highpass Hold'), 'highpass')
  assert.equal(worldZoneStem(undefined), null)
  assert.equal(worldZoneStem('Nowhere Special'), null)
})

test('ready is the graph`s Ready; a step waits on the open steps that make what it takes', () => {
  const g = graph()
  const steps = worldSteps(g, {}, npcs)
  const by = new Map(steps.map((s) => [s.verb, s]))
  const buy = steps.find((s) => s.zone === 'highpass' && s.ready)
  assert.ok(buy !== undefined, 'buying the champagne in Highpass is ready now')
  const tykar = steps.find((s) => s.npc === 'Tykar Renlin')
  assert.ok(tykar !== undefined && !tykar.ready)
  assert.ok(tykar.blockers.includes(buy.key), 'Tykar waits on the champagne step')
  assert.equal(tykar.hard, false)
  assert.equal(buy.kind, 'item', 'buying is an item step (the Loot or buy filter)')
  assert.equal(tykar.kind, 'hand', 'Tykar takes a hand-in')
  assert.ok(by.size > 0)
  // no step on the map is a faction gate or coin: neither is a place
  for (const s of steps) assert.ok(!s.key.startsWith('g:') && !s.key.startsWith('c:'), s.key)
})

test('a known standing not met is a lack no walking clears', () => {
  const g = graph({}, { 'Knights of Truth': 'Indifferent' })
  const altunic = worldSteps(g, { 'Knights of Truth': 'Indifferent' }, npcs).find((s) => s.npc === 'Altunic Jartin')
  assert.ok(altunic !== undefined)
  assert.equal(altunic.hard, true)
})

test('counts per zone, and the leftovers split by why the route left them', () => {
  const steps = worldSteps(graph(), {}, npcs)
  const counts = worldStepCounts(steps)
  assert.ok((counts.get('highpass')?.ready ?? 0) >= 1)
  const route = buildRoute({ steps, adj: new Map(), start: 'highpass', mode: 'near', open: () => true })
  const left = worldLeftovers(steps, new Set(route.at.keys()), (z) => z !== 'freportn')
  assert.equal(left.waiting.length + left.closed.length + left.noZone.length + route.at.size, steps.length)
  assert.ok(left.closed.every((s) => s.zone === 'freportn'))
})

const mob = (name: string, zones: string[], drops: string[], level?: string): MobEntry => ({ name, page: name, zones, drops, ...(level === undefined ? {} : { level }) }) as unknown as MobEntry

test('wishes: one line per wished item per zone, upgrade suffixes folded, item names A to Z', () => {
  const wished = new Map([['ghoulbane', 'Ghoulbane'], ['fine steel sword', 'Fine Steel Sword']])
  const w = worldWishes(wished, [mob('a ghoul', ['Befallen'], ['Ghoulbane +1', 'Bone Chips']), mob('a skeleton', ['Befallen'], ['Ghoulbane', 'Fine Steel Sword'])], false)
  assert.deepEqual(w.get('befallen')?.map((x) => `${x.item}:${x.mob}`), ['Fine Steel Sword:a skeleton', 'Ghoulbane:a ghoul'])
  assert.equal(worldWishes(new Map(), [], false).size, 0)
})

test('levels: a zone`s band judged against the level, in the Where to level words', () => {
  const band = { n: 20, typical: [10, 18] as const, min: 8, max: 25 }
  const l = worldLevels(new Map([['Befallen', band], ['Lavastorm Mountains', { n: 20, typical: [30, 40] as const, min: 25, max: 50 }]]), 14, false)
  assert.equal(l.get('befallen')?.fit, 'even')
  assert.equal(l.get('lavastorm')?.fit, 'deadly')
  assert.equal(l.get('befallen')?.best, 1)
  assert.match(levelLine(l.get('befallen')!), /^Leveling here: L10-18, on level/)
  assert.equal(worldLevels(new Map([['Befallen', band]]), 0, false).size, 0, 'no level, no layer')
})
