// "How to raise" a faction a quest step needs (src/shared/quests/questFactionRaise.ts). Owner, 2026-12-04: "It
// wouldn't hurt to have maybe a drop down potentially or expandable list or something, but again, we don't want
// to overwhelm them. They can always go to that page." A few best kills from the mob pages' faction lines: the
// ones costing no faction the plan needs first, then the gain, then the level; out-of-era mobs never.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QUEST_RAISE_SHOWN, questRaiseKills, questRaiseSideWords } from '../src/shared/quests/questFactionRaise'
import type { MobEntry } from '../src/shared/mobTypes'

const mob = (name: string, level: string, factions: [string, string][], extra: Partial<MobEntry> = {}): MobEntry => ({
  page: name,
  name,
  level,
  zones: ['Kerra Isle'],
  factions: factions.map(([f]) => f),
  factionAmounts: factions.map(([, a]) => a),
  ...extra
})

const MOBS: MobEntry[] = [
  mob('A kerran puma', '1-5', [['Deepwater Knights', '5'], ['Kerra Isle', '5']], { loc: [{ ns: 10, ew: -20 }] }),
  mob('Atdehim Sqonci', '45', [['Heretics', '-100'], ['Deepwater Knights', '100']], { zones: ['Paineel'] }),
  mob('Guard Ackin', '36', [['Heretics', '-25'], ['Deepwater Knights', '25']], { zones: ['Paineel'] }),
  mob('A young shark', '1', [['Heretics', '-30'], ['Deepwater Knights', '10']]),
  mob('Sentinel', '30', [['Deepwater Knights', '5..10']]),
  mob('Sentinel', '31', [['Deepwater Knights', '5']]),
  mob('Banker Javen', '40', [['Deepwater Knights', '+']]),
  mob('Dirkog Steelhand', '60', [['Deepwater Knights', '100']], { outOfEra: true }),
  mob('Bait Masterson', '25', [['Deepwater Knights', '-30'], ['Heretics', '10']]),
  mob('A spirit', '1', [['DeepwaterKnights', '10?']])
]

const NEEDS = new Map([
  ['heretics', 'Warmly'],
  ['deepwater knights', 'Warmly']
])
const inEra = (m: MobEntry): boolean => m.outOfEra !== true

test('the kills that raise it: costing nothing the plan needs first, then the gain, then the lowest level; out of era and losses never', () => {
  const r = questRaiseKills('Deepwater Knights', MOBS, NEEDS, { inEra, shown: 20 })
  assert.deepEqual(
    r.rows.map((x) => `${x.mob} ${x.gain}`),
    ['A spirit +10?', 'A kerran puma +5', 'Sentinel +5..+10', 'Banker Javen +?', 'Atdehim Sqonci +100', 'Guard Ackin +25', 'A young shark +10']
  )
  assert.equal(r.total, 7, 'one row per name (two Sentinel pages), Bait Masterson lowers it, Dirkog is out of era')
})

test("each row: its cost on a faction the plan needs (never the raised one), how many others it moves, its spot", () => {
  const r = questRaiseKills('Deepwater Knights', MOBS, NEEDS, { inEra, shown: 20 })
  const by = new Map(r.rows.map((x) => [x.mob, x]))
  assert.deepEqual(by.get('Atdehim Sqonci')?.sides, [{ faction: 'Heretics', amount: -100, neededAt: 'Warmly' }])
  assert.equal(questRaiseSideWords(by.get('Atdehim Sqonci')?.sides ?? []), 'lowers Heretics (-100), needed Warmly')
  assert.equal(by.get('A kerran puma')?.others, 1, 'Kerra Isle is moved, not needed: counted, not a cost')
  assert.deepEqual(by.get('A kerran puma')?.loc, { ns: 10, ew: -20 })
  assert.equal(by.get('A kerran puma')?.zone, 'Kerra Isle')
})

test('a few, not all (owner: "we don\'t want to overwhelm them"); nothing needed means gain then level', () => {
  const r = questRaiseKills('Deepwater Knights', MOBS, new Map(), { inEra })
  assert.equal(r.rows.length, QUEST_RAISE_SHOWN)
  assert.deepEqual(r.rows.slice(0, 3).map((x) => x.mob), ['Atdehim Sqonci', 'Guard Ackin', 'A spirit'])
  assert.deepEqual(questRaiseKills('Nobody', MOBS, NEEDS, { inEra }), { rows: [], total: 0 })
})
