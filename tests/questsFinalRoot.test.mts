// The final hand-in is never lost. Found by the review (2026-12-02): 60 step quests drew no hand node,
// 53 dropped hand-ins their own page names (Curscale Armor was the single node "Kill a scaled wolf
// pup"). And an armour-set page has one root per piece, never one piece chained under another.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questDone } from '../src/shared/quests/questGraphView'
import { giverName } from '../src/shared/quests/questTemplate'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

test('a root that is not a hand-in is wrapped in the hand-in to the giver yielding the reward', () => {
  const q = entry('Curscale', { giver: 'Groflah Steadirt (-211, -884)', rewards: [{ name: 'Curscale Helm' }] })
  const details = { Curscale: detailWith([step({ kind: 'kill', text: 'Kill a scaled wolf pup', npc: 'a scaled wolf pup', receives: ['Scaled Wolf Pelt'] })], { handIns: [{ item: 'Scaled Wolf Pelt' }, { item: 'Tanned Hide', count: 2 }] }) }
  const g = buildQuestGraph(input([q], { details, items: {} }))
  const root = must(g.byKey, 'r:Curscale')
  assert.deepEqual([root.kind, root.npc, root.item], ['hand', 'Groflah Steadirt', 'Curscale Helm'])
  const kids = root.kids.map((k) => must(g.byKey, k))
  assert.ok(kids.some((k) => k.kind === 'kill' && k.item === 'Scaled Wolf Pelt'))
  assert.ok(kids.some((k) => k.item === 'Tanned Hide'), 'the stated hand-in no step carries joins the final hand-in')
  assert.deepEqual(root.gives, [{ item: 'Tanned Hide', count: 2 }])
})

test('a final hand-in missing a stated hand-in gets it as a kid and in what it gives', () => {
  const q = entry('Iron', { giver: 'Smith', rewards: [{ name: 'Cold Iron Blade' }] })
  const details = { Iron: detailWith([step({ kind: 'give', text: 'Give ore', npc: 'Smith', gives: [{ item: 'Ore' }], receives: ['Cold Iron Blade'] })], { handIns: [{ item: 'Ore' }, { item: 'Coal' }] }) }
  const g = buildQuestGraph(input([q], { details, items: {} }))
  const root = must(g.byKey, 'r:Iron')
  assert.deepEqual(root.gives, [{ item: 'Ore' }, { item: 'Coal' }])
  assert.ok(root.kids.includes('i:coal'))
  assert.equal(root.verb, 'Give Ore + Coal to Smith')
})

test('an armour set: one root per piece, none under another; done only when every piece is', () => {
  const q = entry('Priest Armor', { giver: 'Elder', rewards: [{ name: 'Helm' }, { name: 'Boots' }, { name: 'Gloves' }] })
  const steps = [
    step({ id: 'h', part: 'Helm', kind: 'give', text: 'Helm', npc: 'Elder', gives: [{ item: 'Helm Mold' }], receives: ['Helm'] }),
    step({ id: 'b', part: 'Boots', kind: 'give', text: 'Boots', npc: 'Elder', gives: [{ item: 'Boot Mold' }], receives: ['Boots'] }),
    step({ id: 'g', part: 'Gloves', kind: 'give', text: 'Gloves', npc: 'Elder', gives: [{ item: 'Glove Mold' }], receives: ['Gloves'] })
  ]
  const g = buildQuestGraph(input([q], { details: { 'Priest Armor': detailWith(steps) }, items: {} }))
  const keys = g.questRootKeys['Priest Armor']
  assert.equal(keys.length, 3)
  assert.equal(new Set(g.roots).size, 3)
  for (const k of keys) assert.deepEqual(must(g.byKey, k).parents, [])
  assert.deepEqual(keys.map((k) => must(g.byKey, k).lines[1]).sort(), ['Boots', 'Gloves', 'Helm'])
  const ticks = { 'Priest Armor|r:Priest Armor': true }
  const part = buildQuestGraph(input([q], { details: { 'Priest Armor': detailWith(steps) }, items: {}, progress: { ticks, plan: [], pins: [] } }))
  assert.equal(questDone(part, 'Priest Armor'), false)
  const all = Object.fromEntries(keys.map((k) => ['Priest Armor|' + k, true]))
  const whole = buildQuestGraph(input([q], { details: { 'Priest Armor': detailWith(steps) }, items: {}, progress: { ticks: all, plan: [], pins: [] } }))
  assert.equal(questDone(whole, 'Priest Armor'), true)
})

test('the giver name drops a stated position and a second giver', () => {
  assert.equal(giverName('Groflah Steadirt (-211, -884)'), 'Groflah Steadirt')
  assert.equal(giverName('Gus, Other Npc'), 'Gus')
  assert.equal(giverName('Ella or Bob'), 'Ella')
  assert.equal(giverName(undefined), undefined)
})

test('one root standing for several rewards is not proven by holding one of them', () => {
  const q = entry('Set', { giver: 'Elder', rewards: [{ name: 'Helm' }, { name: 'Boots' }] })
  const details = { Set: detailWith([step({ kind: 'give', text: 'x', npc: 'Elder', gives: [{ item: 'Mold' }], receives: ['Helm'] })]) }
  const items = { Helm: { sources: [{ kind: 'questReward' as const, from: 'Set' }], flags: ['NO DROP'] } }
  const g = buildQuestGraph(input([q], { details, items, evidence: { held: { helm: 1 }, handIns: [], looted: {}, standings: {} } }))
  assert.notEqual(must(g.byKey, 'r:Set').state, 'held')
})
