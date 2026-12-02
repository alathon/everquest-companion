// Prose is not a step. Found by the review (2026-12-02): 136 prose nodes, and on 22 quests the first
// Next tile was a prose line ("Do: Note: If you are in a group...").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questNodeTitle } from '../src/shared/quests/questGraphView'
import { questNextSteps } from '../src/shared/quests/questNext'
import { foldProse } from '../src/shared/quests/questProse'
import { shortTitle } from '../src/shared/quests/questText'
import { detailWith, entry, input, items, npcs, step } from './questsGraphFixtures.mts'

const LONG = 'Quest for the Soulfire first, ending with the Paladin turning in all four parts to Brother Hayle in Splitpaw'

const steps = [
  step({ id: 'note', part: 'A', kind: 'other', text: 'Note: If you are in a group, everyone must hail him.' }),
  step({ id: 'go', part: 'A', kind: 'travel', text: 'Go to Merko in West Freeport', npc: 'Merko Quetalis', zone: 'West Freeport' }),
  step({ id: 'give', part: 'A', kind: 'give', text: 'Give the sac', gives: [{ item: 'A Spider Venom Sac' }], receives: ['Token'] }),
  step({ id: 'prose', part: 'B', kind: 'other', text: LONG }),
  step({ id: 'end', part: 'B', kind: 'give', text: 'Final', npc: 'Gus', gives: [{ item: 'Token' }], receives: ['Hat'] })
]
const q = entry('Prosy', { giver: 'Gus', rewards: [{ name: 'Hat' }] })

test('a Note line and a travel line with an NPC draw no node; they ride on the next step', () => {
  const f = foldProse(steps)
  assert.deepEqual(f.steps.map((s) => s.id), ['give', 'prose', 'end'])
  assert.equal(f.steps[0].npc, 'Merko Quetalis')
  assert.equal(f.steps[0].zone, 'West Freeport')
  assert.deepEqual(f.notes.get('give'), ['Note: If you are in a group, everyone must hail him.', 'Go to Merko in West Freeport'])
  const g = buildQuestGraph(input([q], { details: { Prosy: detailWith(steps) } }))
  assert.ok(!g.nodes.some((n) => n.text?.startsWith('Note:')))
  const token = must(g.byKey, 'i:token')
  assert.equal(token.npc, 'Merko Quetalis')
  assert.equal(token.notes?.length, 2)
})

test('a free-text step ranks below every item, kill and hand-in; a long line is cut on the node, whole in its title', () => {
  const g = buildQuestGraph(input([q], { details: { Prosy: detailWith(steps) } }))
  const tiles = questNextSteps(g, { items, npcs }, 5)
  assert.notEqual(tiles[0].label, 'Do')
  const prose = g.nodes.find((n) => n.kind === 'other')!
  assert.ok(prose.lines[1].length <= 48, prose.lines[1])
  assert.ok(prose.lines[1].endsWith('…'))
  assert.ok(questNodeTitle(prose).includes(LONG))
  assert.equal(shortTitle('Short line'), 'Short line')
  assert.equal(shortTitle('one two three four five six', 15), 'one two three…')
})
