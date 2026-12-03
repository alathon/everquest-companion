// Honesty about where steps came from, said quietly (plan D23): a walkthrough reading may miss steps
// (a short caution beside the steps), a page whose walkthrough names more hand-ins than the steps cover
// says so in a warning-tone note, and an AI / owner / log reading is a small tag at the page's foot.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questStepsProvenance } from '../src/shared/quests/questPageView'
import { entry, input } from './questsGraphFixtures.mts'

test('the header keeps only a caution that changes play: a walkthrough may miss steps, partial steps warned (plan D23)', () => {
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'checklist' }), { caution: '', foot: "Steps from the wiki page's checklist." })
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'walkthrough' }), { caution: 'May miss steps', foot: 'Steps read from the wiki walkthrough.' })
  const partial = questStepsProvenance({ stepsFrom: 'walkthrough', stepsPartial: true })
  assert.equal(partial.partialNote, 'The walkthrough names more hand-ins than these steps cover: check the wiki page.')
  assert.deepEqual(questStepsProvenance(undefined), { caution: '', foot: '' })
})

test('an AI, owner or log reading is a quiet tag whose hover names the revision, never a header sentence (plan D23, F4.8)', () => {
  assert.deepEqual(questStepsProvenance({ stepsFrom: 'ai', reviewRev: 4321, pageRev: 4321 }), {
    caution: '',
    foot: '',
    tag: { label: 'AI enhanced', hover: 'Steps read by AI from the wiki page at revision 4321.' }
  })
  assert.equal(questStepsProvenance({ stepsFrom: 'owner', reviewRev: 99 }).tag?.label, 'Set by hand')
  assert.match(questStepsProvenance({ stepsFrom: 'owner', reviewRev: 99 }).tag?.hover ?? '', /revision 99/)
  assert.equal(questStepsProvenance({ stepsFrom: 'log', reviewRev: 7 }).tag?.label, 'From a game log')
  assert.match(questStepsProvenance({ stepsFrom: 'log', pageRev: 8 }).tag?.hover ?? '', /revision 8/)
})

test('an override that changed only details (not the steps) tags the page AI enhanced', () => {
  const c = questStepsProvenance({ stepsFrom: 'checklist', reviewRev: 55 })
  assert.equal(c.caution, '')
  assert.deepEqual(c.tag, { label: 'AI enhanced', hover: 'Some details read by AI from the wiki page at revision 55.' })
  assert.match(questStepsProvenance({ stepsFrom: 'walkthrough', reviewRev: 56 }).tag?.hover ?? '', /revision 56/)
  assert.equal(questStepsProvenance({ stepsFrom: 'checklist' }).tag, undefined)
})

test('a sparse quest with no stated hand-ins leaves out the items the page only mentions', () => {
  const q = entry('Sparse', { giver: 'Gus', rewards: [{ name: 'Hat' }], requiredItems: ['Bone Chips', 'Water Flask'] })
  const g = buildQuestGraph(input([q], { details: { Sparse: { mentioned: ['Water Flask'] } } }))
  assert.deepEqual(g.byKey.get('r:Sparse')?.kids, ['i:bone chips'])
})
