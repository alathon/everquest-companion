// reincarnationPenaltyTable.test.mts — the Reincarnations panel's "Races and classes penalty" and its
// per-line counts (owner, 2026-12-06; src/shared/reincarnationPenalty.ts `penaltyMembers`,
// `currentLoadout`, `loadoutPenalty`). Malkil's five reincarnations (his log's race and class sets and
// ranks; times made up): the panel read "Froglok rank 3" on a line that was Froglok's first.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentLoadout, loadoutPenalty, penaltyBook, penaltyMembers } from '../src/shared/reincarnationPenalty'
import { reincarnations } from '../src/shared/reincarnationClimbs'
import type { AASpendEvent } from '../src/shared/types'

const MIN = 60_000
const OCT = new Date(2026, 9, 1, 12).getTime()
const DEC_9 = new Date(2026, 11, 9, 12).getTime() // after Rulers of Kunark: the cap is 55

function lines(ts: number, race: [string, number], classes: [string, number][]): AASpendEvent[] {
  const line = (kind: string, name: string, rank: number): AASpendEvent =>
    rank > 1 ? { ts, ability: `${kind} Reincarnation: ${name} ${String(rank)}`, cost: 0, rank } : { ts, ability: `${kind} Reincarnation: ${name}`, cost: 0 }
  return [line('Race', race[0], race[1]), ...classes.map(([c, r]) => line('Class', c, r))]
}

const R = [OCT + 1000 * MIN, OCT + 2000 * MIN, OCT + 3000 * MIN, OCT + 4000 * MIN, OCT + 6000 * MIN]
const SPENDS = [
  ...lines(R[0], ['Iksar', 1], [['Ranger', 1], ['Bard', 1], ['Beastlord', 1]]),
  ...lines(R[1], ['Erudite', 1], [['Ranger', 2], ['Wizard', 1], ['Magician', 1]]),
  ...lines(R[2], ['Erudite', 2], [['Paladin', 1], ['Druid', 1], ['Beastlord', 2]]),
  ...lines(R[3], ['Froglok', 1], [['Ranger', 3], ['Wizard', 2], ['Magician', 2]]),
  ...lines(R[4], ['Froglok', 2], [['Wizard', 3], ['Magician', 3], ['Beastlord', 3]])
]
const FOUND = reincarnations(
  R.map((t) => ({ ts: t + MIN, level: 2 })),
  SPENDS
).sort((a, b) => a.ts - b.ts)

test("each line's own count: Froglok 1 then 2, the classes beside it at theirs (not the highest class rank on the race)", () => {
  const book = penaltyBook(FOUND)
  const named = (i: number): string[] => book.members(i).map((m) => `${m.name} ${String(m.count)}`)
  assert.deepEqual(named(3), ['Froglok 1', 'Ranger 3', 'Wizard 2', 'Magician 2'])
  assert.deepEqual(named(4), ['Froglok 2', 'Wizard 3', 'Magician 3', 'Beastlord 3'])
})

test('races and classes: each with its count, the lines it came from with the rank they stated, races first', () => {
  const rows = penaltyMembers(FOUND)
  assert.deepEqual(
    rows.map((r) => `${r.kind} ${r.name} ${String(r.count)}`),
    [
      'Race Erudite 2',
      'Race Froglok 2',
      'Race Iksar 1',
      'Class Beastlord 3',
      'Class Magician 3',
      'Class Ranger 3',
      'Class Wizard 3',
      'Class Bard 1',
      'Class Druid 1',
      'Class Paladin 1'
    ]
  )
  const froglok = rows.find((r) => r.name === 'Froglok')
  assert.deepEqual(froglok?.lines, [
    { ts: R[3], stated: null, count: 1 },
    { ts: R[4], stated: 2, count: 2 }
  ])
})

test('the loadout in play: detected classes take the race of the latest reincarnation that named them', () => {
  const book = penaltyBook(FOUND)
  const now = currentLoadout(FOUND, ['Ranger', 'Wizard', 'Magician'])
  assert.deepEqual(now, { race: 'Froglok', classes: ['Ranger', 'Wizard', 'Magician'], from: 'detected' })
  // Froglok 2, Ranger 3, Wizard 3, Magician 3 now: the highest is 3
  assert.deepEqual(loadoutPenalty(book, now!, 50), { rank: 3, levels: 'levels 1-50', who: 'Ranger, Wizard, Magician reincarnated 3 times, the highest in this loadout' })
  assert.equal(loadoutPenalty(book, now!, 55).levels, 'levels 1-50, none for 51-55', 'made at 50: none past it after Rulers of Kunark')
})

test('no classes detected: the latest reincarnation; classes no reincarnation named: race unknown, classes alone', () => {
  const book = penaltyBook(FOUND)
  assert.deepEqual(currentLoadout(FOUND, null), { race: 'Froglok', classes: ['Wizard', 'Magician', 'Beastlord'], from: 'reincarnation' })
  const fresh = currentLoadout(FOUND, ['Cleric', 'Monk', 'Rogue'])
  assert.equal(fresh?.race, null)
  assert.deepEqual(loadoutPenalty(book, fresh!, 50), { rank: 0, levels: 'levels 1-50', who: 'nothing in this loadout was reincarnated' })
  assert.equal(currentLoadout([], null), null)
})

test('a reincarnation from 55 after Kunark pays to 55', () => {
  const found = reincarnations([{ ts: DEC_9 + MIN, level: 2 }], lines(DEC_9, ['Iksar', 1], [['Warrior', 1], ['Monk', 1], ['Shaman', 1]]))
  const book = penaltyBook(found)
  const l = currentLoadout(found, null)
  assert.deepEqual(loadoutPenalty(book, l!, 55), { rank: 1, levels: 'levels 1-55', who: 'Iksar, Warrior, Monk, Shaman reincarnated once, the highest in this loadout' })
})
