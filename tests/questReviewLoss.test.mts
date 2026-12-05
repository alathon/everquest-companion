// The quest pack before and after a change, on every changed page (scripts/sources/questReviewLoss.ts): what a
// player loses fails the check, what the page still carries is noted. Hand-written details, no model.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questLoss } from '../scripts/sources/questReviewLoss'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail, QuestStep } from '../src/shared/quests/types'

const PAGE = 'A Doll for Indaria'
const QUESTS = new Map<string, QuestEntry>([[PAGE, { name: PAGE, page: PAGE, giver: 'Indaria', requiredItems: ['A Doll'], factions: [{ name: 'Guards of Qeynos', up: true }] } as QuestEntry]])
const step = (id: string, over: Partial<QuestStep>): QuestStep => ({ id, order: 0, kind: 'other', text: id, ...over })
const give = step('g', { kind: 'give', npc: 'Indaria', gives: [{ item: 'A Doll' }], factions: [{ faction: 'Guards of Qeynos', up: true }] })

test('steps the page still carries are noted, not lost: a hail, a source of a handed item, the no-step hand-in', () => {
  const base: QuestDetail = { steps: [step('h', { kind: 'talk', npc: 'Indaria', note: 'at night' }), step('l', { kind: 'loot', npc: 'a shark', receives: ['A Doll'] }), give] }
  const r = questLoss({ [PAGE]: base }, { [PAGE]: {} }, QUESTS)
  assert.equal(r.lost, 0, JSON.stringify(r.pages))
  assert.deepEqual(r.kept, { 'a talk to a known NPC, nothing new yielded': 1, 'a source of an item the page has (its card shows sources)': 1, 'the no-step hand-in': 1 })
  assert.deepEqual(r.pages[0].noted.sort(), ['a faction hit now only on the catalog line: guardsofqeynos+', 'a note went with its step: "at night"'])
  assert.equal(r.idsGone, 3)
})

test('what a player needs is lost: a hand-in to another NPC, words to say, a standing, a danger, a prereq', () => {
  const base: QuestDetail = {
    steps: [give, step('t', { kind: 'talk', npc: 'Indaria', say: 'I will help' }), step('d', { kind: 'give', npc: 'Guard Willia', gives: [{ item: 'A Note' }], gate: { standing: 'Amiable', text: 'amiable' }, warn: 'He will attack you' })],
    prereqQuests: ['Rat Whiskers']
  }
  const head: QuestDetail = { steps: [give] }
  const r = questLoss({ [PAGE]: base }, { [PAGE]: head }, QUESTS)
  const lost = r.pages[0].lost
  assert.ok(lost.some((l) => l.startsWith('a step: give Guard Willia')), lost.join('\n'))
  assert.ok(lost.some((l) => l.startsWith('a step: talk Indaria')), 'words to say no step or say line states')
  assert.ok(lost.includes('a prereq: Rat Whiskers'))
  assert.ok(lost.some((l) => l.startsWith('a fact: standing amiable')))
  assert.ok(lost.some((l) => l.startsWith('a fact: danger')))
  assert.equal(questLoss({ [PAGE]: head }, { [PAGE]: head }, QUESTS).changed, 0, 'an unchanged page is not looked at')
})
