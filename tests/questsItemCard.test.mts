// The item card in the Quests tab (owner, 2026-12-02): it opens over an ITEM NAME only, so a node's
// text is split into its item names and plain text; which items a node names; the lookup name.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questItemCardName, questNodeItems, questTextParts } from '../src/shared/quests/questItemCard'
import { questNextSteps } from '../src/shared/quests/questNext'
import { input, items, npcs, RZ, zimel } from './questsGraphFixtures.mts'

test('the card looks an item up by its resolved wiki page when the quest spelling is no page title', () => {
  assert.equal(questItemCardName('Bunker Cell #1', { page: 'Bunker Cell No 1' }), 'Bunker Cell No 1')
  assert.equal(questItemCardName('Cloth Shirt', {}), 'Cloth Shirt')
  assert.equal(questItemCardName('Cloth Shirt', undefined), 'Cloth Shirt')
  assert.equal(questItemCardName('Cloth Shirt', { page: '  ' }), 'Cloth Shirt')
})

test('which items a node names: a final step its rewards then hand-ins, a hand-in its yield then what it gives; none for gates', () => {
  const g = buildQuestGraph(input([zimel]))
  assert.deepEqual(questNodeItems(g.byKey.get(RZ)!), ['SoulFire', 'Note', 'Testimony', 'Glowing Sword Hilt', 'Brilliant Sword of Faith'])
  const prisoner = g.nodes.find((n) => n.step?.id === 'prisoner')!
  assert.deepEqual(questNodeItems(prisoner), ['H. K. 102', 'Bog Juice', 'Edible Goo', 'Bunker Cell #1'])
  assert.deepEqual(questNodeItems(g.nodes.find((n) => n.kind === 'gate')!), [])
  assert.deepEqual(questNodeItems({ kind: 'kill', yields: ['A', 'B'], item: 'A' }), ['A', 'B'])
  assert.deepEqual(questNodeItems({ kind: 'talk' }), [])
})

test('a line splits into its item names and plain text; longer names first; each name is its own part', () => {
  assert.deepEqual(questTextParts('Give Note + Testimony to Brother Hayle', ['Note', 'Testimony']), [
    { text: 'Give ' },
    { text: 'Note', item: 'Note' },
    { text: ' + ' },
    { text: 'Testimony', item: 'Testimony' },
    { text: ' to Brother Hayle' }
  ])
  assert.deepEqual(questTextParts('Jagged Blade of War +2 more', ['Jagged Blade of War', 'Shield']), [{ text: 'Jagged Blade of War', item: 'Jagged Blade of War' }, { text: ' +2 more' }])
  assert.deepEqual(questTextParts('Token of Truth', ['Token', 'Token of Truth']), [{ text: 'Token of Truth', item: 'Token of Truth' }])
  assert.deepEqual(questTextParts('Kill Xicotl', ['Glowing Sword Hilt']), [{ text: 'Kill Xicotl' }])
  assert.deepEqual(questTextParts('A Very Long Item Name That Was Cut…', ['A Very Long Item Name That Was Cut Short Here']), [{ text: 'A Very Long Item Name That Was Cut…', item: 'A Very Long Item Name That Was Cut Short Here' }])
  const parts = questTextParts('Give note to Gus', ['Note'])
  assert.equal(parts.map((p) => p.text).join(''), 'Give note to Gus', 'nothing is lost or reordered')
})

test('every graph node name line and Next tile keeps its text whole when split, and names its own items', () => {
  const g = buildQuestGraph(input([zimel]))
  for (const n of g.nodes) {
    const parts = questTextParts(n.lines[1], questNodeItems(n))
    assert.equal(parts.map((p) => p.text).join(''), n.lines[1], n.key)
  }
  for (const t of questNextSteps(g, { items, npcs }, 4)) assert.deepEqual(t.items, questNodeItems(g.byKey.get(t.key)!))
})
