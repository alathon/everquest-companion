// A quest started over ignores hand-ins the log saw before its since-time (22 repeatable quests read
// done forever before this; a quest begun again could not be cleared).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestEvidence } from '../src/shared/quests/types'
import { ZIMEL, input, zimel } from './questsGraphFixtures.mts'

const ev = (o: Partial<QuestEvidence>): QuestEvidence => ({ held: {}, handIns: [], looted: {}, standings: {}, ...o })
const evidence = ev({ handIns: [{ ts: 100, npc: 'tykar renlin', item: "drom's champagne", count: 4 }] })

test('hand-ins before a Start over do not count for that quest; later ones do', () => {
  const before = buildQuestGraph(input([zimel], { evidence }))
  assert.equal(before.byKey.get('i:bunker cell #1')?.state, 'done')
  const over = buildQuestGraph(input([zimel], { evidence, progress: { ticks: {}, plan: [], pins: [], since: { [ZIMEL]: 500 } } }))
  assert.equal(over.byKey.get('i:bunker cell #1')?.state, 'todo')
  const again = ev({ handIns: [...evidence.handIns, { ts: 900, npc: 'tykar renlin', item: "drom's champagne", count: 4 }] })
  const redone = buildQuestGraph(input([zimel], { evidence: again, progress: { ticks: {}, plan: [], pins: [], since: { [ZIMEL]: 500 } } }))
  assert.deepEqual(redone.byKey.get('i:bunker cell #1')?.evidence, { ts: 900, npc: 'Tykar Renlin' })
  // another quest's Start over changes nothing here
  const other = buildQuestGraph(input([zimel], { evidence, progress: { ticks: {}, plan: [], pins: [], since: { Other: 500 } } }))
  assert.equal(other.byKey.get('i:bunker cell #1')?.state, 'done')
})
