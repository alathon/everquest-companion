// questsBrowseSort — the Quests list's sortable headers and its reward line
// (shared/quests/questBrowseSort.ts; owner, 2026-12-03: "all tabular grids need columns to be sortable
// always", and the Monk Epic Quest's Celestial Fists cut from its row).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { questRewardLine, questRewardWords, questSortNatural, sortQuestRows } from '../src/shared/quests/questBrowseSort'
import type { QuestBrowseRow } from '../src/shared/quests/questBrowse'
import type { QuestEntry } from '../src/shared/types'

function row(name: string, extra: Partial<QuestEntry> = {}, pinned = false): QuestBrowseRow {
  return { quest: { name, page: name, ...extra } as QuestEntry, pinned, epic: false, rank: 0 }
}

const ROWS = [
  row('Bravo', { minLevel: 20, startZone: 'Qeynos', classes: ['Warrior'] }),
  row('alpha', { minLevel: 5, startZone: 'Freeport', classes: ['Monk'] }),
  row('Charlie'),
  row('Delta', { minLevel: 5, startZone: 'Akanon' }, true)
]
const names = (rows: readonly QuestBrowseRow[]): string[] => rows.map((r) => r.quest.name)
const none = new Set<string>()

test('no column sorted: the list keeps browseQuests\' order', () => {
  assert.equal(sortQuestRows(ROWS, null, none), ROWS)
})

test('Level sorts the whole list numerically, "?" last both ways, pins on top', () => {
  assert.equal(questSortNatural('level'), 'asc')
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'level', dir: 'asc' }, none)), ['Delta', 'alpha', 'Bravo', 'Charlie'])
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'level', dir: 'desc' }, none)), ['Delta', 'Bravo', 'alpha', 'Charlie'], 'unknown level still last')
})

test('Quest sorts case-blind, Start by zone then giver with no zone last, Plan puts the planned first', () => {
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'quest', dir: 'asc' }, none)), ['Delta', 'alpha', 'Bravo', 'Charlie'])
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'start', dir: 'asc' }, none)), ['Delta', 'alpha', 'Bravo', 'Charlie'])
  assert.equal(questSortNatural('plan'), 'desc')
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'plan', dir: 'desc' }, new Set(['Charlie']))), ['Delta', 'Charlie', 'alpha', 'Bravo'], 'ties by name, A to Z')
  assert.deepEqual(names(sortQuestRows(ROWS, { key: 'classes', dir: 'asc' }, none)), ['Delta', 'alpha', 'Bravo', 'Charlie'], 'MNK before WAR; no classes last')
})

test('the reward line names up to three rewards, and past three the first and the last', () => {
  const r = (...n: string[]): { name: string }[] => n.map((name) => ({ name }))
  assert.equal(questRewardWords(questRewardLine(undefined)), '')
  assert.equal(questRewardWords(questRewardLine(r('A', 'B', 'C'))), 'A, B, C')
  const long = questRewardLine(r('A', 'B', 'C', 'D', 'E'))
  assert.equal(questRewardWords(long), 'A, +3 more, E')
  assert.deepEqual(long.more, ['B', 'C', 'D'], 'the hover lists the rest')
})

test('the Monk Epic Quest row names Celestial Fists without a search (owner report, 2026-12-03)', () => {
  const pack = JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/quests.json', import.meta.url), 'utf8')) as { quests: QuestEntry[] }
  const quests = pack.quests
  const monk = quests.find((q) => q.name === 'Monk Epic Quest')
  assert.ok(monk !== undefined, 'the pack carries the Monk Epic Quest')
  assert.match(questRewardWords(questRewardLine(monk.rewards)), /Celestial Fists/)
  for (const q of quests) {
    const rewards = q.rewards ?? []
    if (rewards.length === 0) continue
    const line = questRewardLine(rewards)
    assert.equal(line.last ?? line.first[line.first.length - 1], rewards[rewards.length - 1].name, `${q.name}: the final reward is named`)
  }
})
