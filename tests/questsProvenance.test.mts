// Honesty about where steps came from: a walkthrough reading may miss steps, and a page whose
// walkthrough names more hand-ins than the steps cover says so in a warning-tone note.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questStepsProvenance } from '../src/shared/quests/questPageView'
import { entry, input } from './questsGraphFixtures.mts'

test('the provenance line: checklist plain, walkthrough with its caution and the wiki link, partial steps warned', () => {
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'checklist' }), { text: "From the page's checklist", wikiLink: false })
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'walkthrough' }), { text: 'Read from the walkthrough. May miss steps: check the wiki page.', wikiLink: true })
  const partial = questStepsProvenance({ stepsFrom: 'walkthrough', stepsPartial: true })
  assert.equal(partial.partialNote, 'The walkthrough names more hand-ins than these steps cover. Check the wiki page.')
  assert.equal(questStepsProvenance(undefined).text, '')
})

test('an override says who made it and at which revision (plan F4.8)', () => {
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'ai', reviewRev: 4321, pageRev: 4321 }), {
    text: 'AI-read from the wiki page (revision 4321). Check the wiki page.',
    wikiLink: true
  })
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'owner', reviewRev: 99 }), { text: 'Set by hand from play (revision 99).', wikiLink: false })
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'log', reviewRev: 7 }), { text: 'Read from a game log (revision 7).', wikiLink: false })
})

test('an override that changed only details (not the steps) adds a small note', () => {
  const c = questStepsProvenance({ stepsFrom: 'checklist', reviewRev: 55 })
  assert.equal(c.text, "From the page's checklist")
  assert.equal(c.reviewNote, 'Some details AI-read (revision 55).')
  assert.equal(questStepsProvenance({ stepsFrom: 'walkthrough', reviewRev: 56 }).reviewNote, 'Some details AI-read (revision 56).')
  assert.equal(questStepsProvenance({ stepsFrom: 'checklist' }).reviewNote, undefined)
  assert.equal(questStepsProvenance({ stepsFrom: 'ai', reviewRev: 1 }).reviewNote, undefined)
})

test('a sparse quest with no stated hand-ins leaves out the items the page only mentions', () => {
  const q = entry('Sparse', { giver: 'Gus', rewards: [{ name: 'Hat' }], requiredItems: ['Bone Chips', 'Water Flask'] })
  const g = buildQuestGraph(input([q], { details: { Sparse: { mentioned: ['Water Flask'] } } }))
  assert.deepEqual(g.byKey.get('r:Sparse')?.kids, ['i:bone chips'])
})
