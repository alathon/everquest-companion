// The `npcTalk` module across an archived log and the live one (src/shared/logArchive/mergeNpcTalk.ts): a talk heard
// in a log archived before the quest went on still ticks its step after a restart.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NPC_TALK_CAP, type NpcTalkRow } from '../src/shared/npcTalk'
import { mergeNpcTalk } from '../src/shared/logArchive/mergeNpcTalk'
import { hasMergeRule, mergeModule } from '../src/shared/logArchive/mergeRules'
import { CAPTURED_MODULES } from '../src/shared/logArchive/modules'

const talk = (ts: number, said = 'I am interested in the broom', text = 'I will construct a replica of the broom of Trilon for you.'): NpcTalkRow => ({ key: 'vira', npc: 'Vira', said, text, ts })

test('the archived exchanges come first, then the live ones; one heard on both sides keeps the live row', () => {
  const shovel = talk(5, 'I am interested in the shovel', 'I will create a replica of the shovel of Ponz for you.')
  assert.deepEqual(mergeNpcTalk([talk(1), shovel], [talk(10)]), [shovel, talk(10)])
  assert.deepEqual(mergeNpcTalk([talk(1)], [shovel]), [talk(1), shovel])
})

test('the cap drops the oldest exchanges', () => {
  const older = Array.from({ length: NPC_TALK_CAP }, (_, i) => talk(i, `say ${String(i)}`))
  const merged = mergeNpcTalk(older, [talk(NPC_TALK_CAP, 'the newest')])
  assert.ok(merged !== null)
  assert.equal(merged.length, NPC_TALK_CAP)
  assert.equal(merged[0]?.ts, 1)
  assert.equal(merged[NPC_TALK_CAP - 1]?.said, 'the newest')
})

test('a state of another shape is not joined', () => {
  assert.equal(mergeNpcTalk({}, []), null)
  assert.equal(mergeNpcTalk([{ ts: 1, npc: 'Vira' }], []), null)
  assert.equal(mergeNpcTalk([], null), null)
})

test('the rule is registered and the module is captured', () => {
  assert.ok(hasMergeRule('npcTalk'))
  assert.ok(CAPTURED_MODULES.includes('npcTalk'))
  const out = mergeModule('npcTalk', [[talk(1)]], [talk(5, 'Hail, Vira', 'I am Vira, elementalist of Solusek Ro.')])
  assert.equal(out.used, 1)
  assert.deepEqual((out.state as NpcTalkRow[]).map((r) => r.ts), [1, 5])
})
