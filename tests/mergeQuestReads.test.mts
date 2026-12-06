// The `questReads` module across an archived log and the live one (src/shared/logArchive/mergeQuestReads.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QUEST_READS_CAP, type QuestReadRow } from '../src/shared/questReads'
import { mergeQuestReads } from '../src/shared/logArchive/mergeQuestReads'
import { hasMergeRule, mergeModule } from '../src/shared/logArchive/mergeRules'
import { CAPTURED_MODULES } from '../src/shared/logArchive/modules'

const PIOUS = 'Burning Soul of the Pious'
const read = (ts: number, item = PIOUS): QuestReadRow => ({ ts, item })

test('the archived reads come first, then the live ones, every read kept', () => {
  assert.deepEqual(mergeQuestReads([read(1), read(2)], [read(10, 'Burning Soul of the Virtuous')]), [read(1), read(2), read(10, 'Burning Soul of the Virtuous')])
})

test('the cap drops the oldest reads', () => {
  const older = Array.from({ length: QUEST_READS_CAP }, (_, i) => read(i))
  const merged = mergeQuestReads(older, [read(QUEST_READS_CAP)])
  assert.ok(merged !== null)
  assert.equal(merged.length, QUEST_READS_CAP)
  assert.equal(merged[0].ts, 1)
  assert.equal(merged[QUEST_READS_CAP - 1].ts, QUEST_READS_CAP)
})

test('a state of another shape is not joined', () => {
  assert.equal(mergeQuestReads({}, []), null)
  assert.equal(mergeQuestReads([{ ts: 1 }], []), null)
  assert.equal(mergeQuestReads([], null), null)
})

test('the rule is registered and the module is captured', () => {
  assert.ok(hasMergeRule('questReads'))
  assert.ok(CAPTURED_MODULES.includes('questReads'))
  const out = mergeModule('questReads', [[read(1)]], [read(5)])
  assert.equal(out.used, 1)
  assert.deepEqual((out.state as QuestReadRow[]).map((r) => r.ts), [1, 5])
})
