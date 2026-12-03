// The next quests in a chain (owner, relayed 2026-12-02: "I have the SoulFire quest in my plan ... it
// doesn't show the Torrid Corrupter etc."; "I shouldn't have to exit the plan to go look at the next
// quest in the chain"): which quests a plan offers (not the planned ones, not what the era rule hides),
// a quest two sources lead to drawn once and linked to both, the cap of five with "+N more", and each
// source's boxes laid out beside its own final step without overlapping.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QUEST_NEXT_SHOWN, questNextAll, questNextGroups, questNextInChain, questNextSentence, questNextUndrawn, type QuestNextInput } from '../src/shared/quests/questNextChain'
import { layoutQuestGraph } from '../src/shared/quests/questLayout'
import type { QuestEntry } from '../src/shared/types'
import type { QuestItemIndex } from '../src/shared/quests/types'

const q = (page: string, o: Partial<QuestEntry> = {}): QuestEntry => ({ name: page, page, ...o })
const zimel = q('Zimel', { rewards: [{ name: 'SoulFire' }] })
const other = q('Other', { rewards: [{ name: 'Gem' }] })
const users = ['Torrid', 'Fiery', 'Paladin Epic', 'Armor of Ro']
const quests = [zimel, other, ...users.map((p) => q(p, p === 'Paladin Epic' ? { eraTag: 'Epics' } : {})), q('Crown', { requiredItems: ['Gem', 'SoulFire'] })]
const items: QuestItemIndex = { SoulFire: { sources: [], usedBy: users }, Gem: { sources: [], usedBy: ['Crown', 'Torrid'] } }
const byPage = new Map(quests.map((x) => [x.page, x]))
const base: QuestNextInput = { sources: [zimel], roots: { Zimel: 'r:Zimel', Other: 'r:Other' }, items, quests, byPage, skip: new Set(), outOfEra: (x) => x.eraTag === 'Epics' }

test('a quest page: every quest its reward leads to, minus what the era rule hides', () => {
  assert.deepEqual(questNextInChain(base).map((l) => l.page), ['Torrid', 'Fiery', 'Armor of Ro'])
  assert.deepEqual(questNextInChain(base)[0]?.from, ['r:Zimel'])
})

test('the plan page: the planned ones are already drawn, so they are not offered', () => {
  const plan = questNextInChain({ ...base, skip: new Set(['Zimel', 'Fiery']) })
  assert.deepEqual(plan.map((l) => l.page), ['Torrid', 'Armor of Ro'])
})

test('two planned quests leading to one next quest: one box, linked to both', () => {
  const links = questNextAll({ ...base, sources: [zimel, other], skip: new Set(['Zimel', 'Other']) })
  const torrid = links.filter((l) => l.page === 'Torrid')
  assert.equal(torrid.length, 1)
  assert.deepEqual(torrid[0]?.from, ['r:Zimel', 'r:Other'])
  assert.deepEqual(torrid[0]?.via, ['Zimel', 'Other'])
  assert.deepEqual(questNextGroups(links, byPage).map((g) => [g.reward, g.links.map((l) => l.page)]), [['SoulFire', ['Torrid', 'Fiery', 'Armor of Ro']], ['Gem', ['Crown']]], 'the list puts a shared quest under its first source')
})

test('five per source, then "+N more", which opens in place', () => {
  const many = Array.from({ length: 8 }, (_, i) => `Next ${String(i)}`)
  const x = { ...base, items: { SoulFire: { sources: [], usedBy: many } }, quests: [zimel, ...many.map((p) => q(p))], byPage: new Map([zimel, ...many.map((p) => q(p))].map((e) => [e.page, e])) }
  const cut = questNextInChain(x)
  assert.equal(QUEST_NEXT_SHOWN, 5)
  assert.equal(cut.length, 6)
  assert.deepEqual(cut.at(-1), { page: '', from: ['r:Zimel'], via: ['Zimel'], more: 3 })
  assert.equal(questNextInChain({ ...x, expanded: new Set(['Zimel']) }).length, 8)
})

test('what the drawn graph cannot show beside a final step goes to the list', () => {
  const links = questNextInChain(base)
  assert.equal(questNextUndrawn(links, null).length, 3, 'the List view: all of them')
  assert.equal(questNextUndrawn(links, new Set(['r:Zimel'])).length, 0)
  assert.equal(questNextUndrawn(links, new Set(['other'])).length, 3, 'Hide complete took the final step')
  assert.equal(questNextSentence('SoulFire', ['Torrid', 'Fiery']), 'SoulFire is used by: Torrid, Fiery')
  assert.equal(questNextSentence('SoulFire', []), '')
})

test('layout: a plan of two quests, each with its own boxes beside its own final step, a shared box once, nothing overlapping', () => {
  // quest A: a1 -> A (final); quest B: b1, b2 -> B (final)
  const g = {
    nodes: [
      { key: 'A', kids: ['a1'], col: 1 },
      { key: 'a1', kids: [], col: 0 },
      { key: 'B', kids: ['b1', 'b2'], col: 1 },
      { key: 'b1', kids: [], col: 0 },
      { key: 'b2', kids: [], col: 0 }
    ],
    roots: ['A', 'B'],
    maxDepth: 1
  }
  const next = [
    { page: 'A1', from: ['A'], via: ['QA'] },
    { page: 'A2', from: ['A'], via: ['QA'] },
    { page: 'Shared', from: ['A', 'B'], via: ['QA', 'QB'] },
    { page: 'B1', from: ['B'], via: ['QB'] },
    { page: 'B2', from: ['B'], via: ['QB'] },
    { page: '', from: ['B'], via: ['QB'], more: 4 }
  ]
  const l = layoutQuestGraph(g, { next })
  assert.equal(l.usedBy.length, 6)
  assert.equal(l.usedBy.filter((u) => u.page === 'Shared').length, 1)
  assert.equal(l.edges.filter((e) => e.to === 'used:Shared').length, 2, 'an edge from each final step')
  const ys = l.usedBy.map((u) => u.y)
  assert.equal(new Set(ys).size, ys.length, 'no two boxes share a row')
  const a = l.byKey.get('A')
  const b = l.byKey.get('B')
  assert.ok(a && b)
  const yOf = (p: string): number => l.usedBy.find((u) => u.page === p)?.y ?? -1
  assert.ok(yOf('A1') < yOf('B1'), "A's boxes above B's, as A sits above B")
  for (const u of l.usedBy) assert.ok(u.x > Math.max(a.x + a.w, b.x + b.w), 'the column right of the final steps')
  assert.ok(l.height >= Math.max(...l.usedBy.map((u) => u.y + u.h)), 'the graph is as tall as its boxes')
  assert.equal(l.usedBy.find((u) => u.more !== undefined)?.via, 'QB')
})
