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
  const page = `${CLEAN}Collect some [[Bone Chips]] first.\n== Reward ==\n[[Fishing Pole]]\n`
  assert.deepEqual(signals(page, GIVE, { ...QUEST, requiredItems: ['L.S. Pouch', 'Bone Chips'] }), ['unaccountedItems'])
  assert.deepEqual(signals(page, GIVE, { ...QUEST, requiredItems: ['L.S. Pouch', 'Fishing Pole'] }), [], 'named only in the Reward section')
  const ingredientsOf = (name: string): string[] => (name === 'L.S. Pouch' ? ['Bone Chips'] : [])
  assert.deepEqual(needSignals({ catalog: { ...QUEST, requiredItems: ['L.S. Pouch', 'Bone Chips'] }, rules: GIVE, wikitext: page, names: NAMES, ingredientsOf }).signals, [], 'a recipe ingredient of a named item')
})

test('walkthroughNoSteps only when the hand-ins alone would be incomplete', () => {
  const one = '== Walkthrough ==\nGive the [[L.S. Pouch]] to [[Lenka Stoutheart]].\n'
  const handOnly: QuestDetail = { handIns: [{ item: 'L.S. Pouch' }] }
  assert.deepEqual(signals(one, handOnly, { ...QUEST, requiredItems: ['L.S. Pouch'] }), [], 'a plain one-turn-in page whose hand-ins cover it')
  assert.deepEqual(signals(`${one}Kill [[Bronto Thudfoot]] on the way.\n`, handOnly, { ...QUEST, requiredItems: ['L.S. Pouch'] }), ['walkthroughNoSteps'], 'an action names another NPC')
  assert.deepEqual(signals(`${one}Then hand her the [[Snapped Pole]].\n`, { handIns: [{ item: 'L.S. Pouch' }, { item: 'Snapped Pole' }] }, { ...QUEST, requiredItems: ['L.S. Pouch', 'Snapped Pole'] }), ['walkthroughNoSteps'], 'two hand-in sentences')
  assert.deepEqual(signals(`${one}Bring [[Bone Chips]] too.\n`, handOnly, { ...QUEST, requiredItems: ['L.S. Pouch', 'Bone Chips'] }), ['unaccountedItems', 'walkthroughNoSteps'])
  assert.deepEqual(signals(one, handOnly, { ...QUEST, requiredItems: ['L.S. Pouch'], coin: '6 gold' }), ['walkthroughNoSteps'], 'a coin cost the hand-ins do not carry')
  const coinPage = '== Walkthrough ==\nHand [[Lenka Stoutheart]] a [[L.S. Pouch]] and 6 gold.\n'
  assert.deepEqual(signals(coinPage, handOnly, { ...QUEST, requiredItems: ['L.S. Pouch'] }), ['walkthroughNoSteps'], 'a coin cost in the hand-in sentence (Ratskin Gloves)')
  assert.deepEqual(signals('== Walkthrough ==\nTalk to her.\n', {}), [], 'no link, nothing to read')
  assert.deepEqual(signals('== Walkthrough ==\nLoot a [[Fish Scales]] from the docks.\n', {}), ['walkthroughNoSteps'], 'no hand-ins, no required items, an action on a link')
})

test('stepsPartial, unsolved', () => {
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

test('getNeverHandedIn: a get step whose item no step hands in or combines (not a reward, not an ingredient)', () => {
  const rules: QuestDetail = { steps: [{ id: 'g', order: 0, kind: 'get', text: 'Obtain Fish Scales', needs: [{ item: 'Fish Scales' }] }, ...(GIVE.steps ?? [])], handIns: GIVE.handIns }
  assert.ok(signals(CLEAN, rules).includes('getNeverHandedIn'))
  const handed: QuestDetail = { ...rules, steps: [...(rules.steps ?? []), { id: 'h', order: 2, kind: 'give', text: 'Give Fish Scales to Lenka', npc: 'Lenka Stoutheart', gives: [{ item: 'Fish Scales' }] }] }
  assert.ok(!signals(CLEAN, handed).includes('getNeverHandedIn'))
  assert.ok(!signals(CLEAN, rules, { ...QUEST, rewards: [{ name: 'Fish Scales' }] }).includes('getNeverHandedIn'), 'obtaining the reward is the end')
  const ingredientsOf = (n: string): string[] => (n === 'L.S. Pouch' ? ['Fish Scales'] : [])
  assert.ok(!needSignals({ catalog: QUEST, rules, wikitext: CLEAN, names: NAMES, ingredientsOf }).signals.includes('getNeverHandedIn'), 'combined into an item the quest names')
})

test('factionHitNoStep: the catalog states changes, two or more give / kill steps, and none carries one from the page', () => {
  const two: QuestDetail = { steps: [...(GIVE.steps ?? []), { id: 'k', order: 1, kind: 'kill', text: 'Kill a rat', npc: 'Bronto Thudfoot', factions: [{ faction: 'Rats', up: false, from: 'mob' }] }], handIns: GIVE.handIns }
  const hit: QuestEntry = { ...QUEST, factions: [{ name: 'Steel Warriors', up: true }] }
  assert.ok(signals(CLEAN, two, hit).includes('factionHitNoStep'), "a mob's hits are not the page's")
  assert.ok(!signals(CLEAN, GIVE, hit).includes('factionHitNoStep'), 'one hand-in: the catalog rule carries it')
  const carried: QuestDetail = { ...two, steps: two.steps?.map((s) => (s.kind === 'give' ? { ...s, factions: [{ faction: 'Steel Warriors', up: true }] } : s)) }
  assert.ok(!signals(CLEAN, carried, hit).includes('factionHitNoStep'))
  assert.ok(!signals(CLEAN, two).includes('factionHitNoStep'), 'no catalog hits')
})
