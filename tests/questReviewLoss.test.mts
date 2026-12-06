// The quest pack before and after a change, on every changed page (scripts/sources/questReviewLoss.ts): what a
// player loses fails the check, what the page still carries is noted. Hand-written details, no model.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questLoss } from '../scripts/sources/questReviewLoss'
import { pageNeeds } from '../scripts/sources/questReviewNeeded'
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

test('a step the page ties a spawn or the only working source to is lost when it goes, though the page still carries its item', () => {
  const hail = step('h', { kind: 'talk', npc: 'Indaria', say: 'I will find it' })
  const shark = step('l', { kind: 'loot', npc: 'Old Sharky', receives: ['A Doll'] })
  const base: QuestDetail = { steps: [hail, shark, give], sayLines: [{ npc: 'Indaria', say: 'I will find it' }] }
  const head: QuestDetail = { sayLines: [{ npc: 'Indaria', say: 'I will find it' }] }
  assert.equal(questLoss({ [PAGE]: base }, { [PAGE]: head }, QUESTS).lost, 0, 'no wikitext: the say line and the item card carry them')
  const text = "* The sharks spawn after you talk to Indaria.\n* A doll from any other shark won't work for the quest; only Old Sharky drops the right one."
  const r = questLoss({ [PAGE]: base }, { [PAGE]: head }, QUESTS, () => pageNeeds(text))
  assert.deepEqual(r.pages[0].lost.map((l) => l.split(':')[0]), ['a step the page needs (a step the page ties a spawn to)', 'a step the page needs (the only source that works)'])
  assert.deepEqual(r.kept, { 'the no-step hand-in': 1 }, 'the hand-in is no shape of its own')
  assert.equal(questLoss({ [PAGE]: base }, { [PAGE]: { ...head, steps: [hail, shark, give] } }, QUESTS, () => pageNeeds(text)).lost, 0, 'still drawn: no loss')
})

test('the same says joined another way, and the same page line with its NPC as our record names it, are no loss', () => {
  const talk = step('t', { kind: 'talk', npc: 'Indaria', say: 'what doll, then I will find it' })
  const fixed = step('g', { kind: 'give', npc: 'Indarra', gives: [{ item: 'A Doll' }] })
  const base: QuestDetail = { steps: [talk, fixed] }
  const head: QuestDetail = { steps: [{ ...talk, say: 'what doll; I will find it' }, { ...fixed, npc: 'Indaria' }] }
  assert.deepEqual(questLoss({ [PAGE]: base }, { [PAGE]: head }, QUESTS).pages, [])
  const moved: QuestDetail = { steps: [{ ...talk, say: 'what doll; I will find it' }, { ...fixed, id: 'g2', npc: 'Guard Willia' }] }
  assert.ok(questLoss({ [PAGE]: base }, { [PAGE]: moved }, QUESTS).pages[0].lost.some((l) => l.startsWith('a step: give Indarra')), 'another line to another NPC still counts')
})

test('a bare line still on the page (its id) is no step that went, whatever its note now says', () => {
  const bare = step('b', { kind: 'other', text: 'Wait for the boat', note: 'at night' })
  const r = questLoss({ [PAGE]: { steps: [bare, give] } }, { [PAGE]: { steps: [{ ...bare, note: 'at night. It spawns every 3 hours.' }, give] } }, QUESTS)
  assert.equal(r.changed, 1)
  assert.deepEqual(r.kept, {})
  assert.deepEqual(r.pages, [])
})
