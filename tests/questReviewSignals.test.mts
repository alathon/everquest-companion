// Need signals (scripts/sources/questReviewSignals.ts, plan D18): each one on a small hand-written
// page in the wiki's quest format (wiki text, not game log), and a page that raises none.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needSignals } from '../scripts/sources/questReviewSignals'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail } from '../src/shared/quests/types'
import { LENKA_QUEST, LENKA_RULES, LENKA_WIKI, NAMES } from './questReviewFixtures.mts'

const QUEST: QuestEntry = { name: 'Q', page: 'Q', giver: 'Lenka Stoutheart' }
const signals = (wikitext: string, rules: QuestDetail, catalog: QuestEntry = QUEST): string[] => needSignals({ catalog, rules, wikitext, names: NAMES }).signals

const GIVE: QuestDetail = { steps: [{ id: 'a', order: 0, kind: 'give', npc: 'Lenka Stoutheart', gives: [{ item: 'L.S. Pouch' }], text: 'Give L.S. Pouch to Lenka Stoutheart' }], handIns: [{ item: 'L.S. Pouch' }] }
const CLEAN = '== Walkthrough ==\nGive the [[L.S. Pouch]] to [[Lenka Stoutheart]].\n'

test('a page the rules read whole raises no signal', () => {
  assert.deepEqual(signals(CLEAN, GIVE), [])
})

test('proseSteps: a rule step with only text', () => {
  const rules: QuestDetail = { ...GIVE, steps: [...(GIVE.steps ?? []), { id: 'b', order: 1, kind: 'other', text: 'Wait for the boat.' }] }
  assert.deepEqual(signals(CLEAN, rules), ['proseSteps'])
})

test('uncoveredHandIn: a hand-in sentence whose item no step carries', () => {
  assert.ok(signals(LENKA_WIKI, LENKA_RULES, LENKA_QUEST).includes('uncoveredHandIn'))
  const r = needSignals({ catalog: QUEST, rules: GIVE, wikitext: `${CLEAN}== Notes ==\nYou can also hand her a [[Fishing Pole]].\n`, names: NAMES })
  assert.deepEqual(r.signals, ['uncoveredHandIn'])
  assert.equal(r.inNotes, true, 'evidence in Notes sends the Notes section to the reader')
})

test('unaccountedItems: a required item no step or hand-in accounts for', () => {
  assert.deepEqual(signals(CLEAN, GIVE, { ...QUEST, requiredItems: ['L.S. Pouch', 'Bone Chips'] }), ['unaccountedItems'])
})

test('walkthroughNoSteps, stepsPartial, unsolved', () => {
  assert.deepEqual(signals('== Walkthrough ==\nTalk to her.\n', {}), ['walkthroughNoSteps'])
  assert.deepEqual(signals(CLEAN, { ...GIVE, stepsPartial: true } as QuestDetail), ['stepsPartial'])
  assert.deepEqual(signals(CLEAN, { ...GIVE, unsolved: true }), ['unsolved'])
})

test('factionWordNoGate: a standing in a faction sentence with no gate read', () => {
  const page = `${CLEAN}You need at least Amiable faction with [[Steel Warriors]] for her to talk.\n`
  assert.deepEqual(signals(page, GIVE), ['factionWordNoGate'])
  const gated: QuestDetail = { ...GIVE, factionGates: [{ faction: 'Steel Warriors', standing: 'Amiable', text: 'Amiable' }] }
  assert.deepEqual(signals(page, gated), [])
  assert.deepEqual(signals(`${CLEAN}She kindly thanks you.\n`, GIVE), [], 'a standing word in plain prose is no signal')
  assert.deepEqual(signals(`${CLEAN}* Your faction standing with [[Steel Warriors]] got better.\n`, GIVE), [], 'a faction hit line is no gate')
})
