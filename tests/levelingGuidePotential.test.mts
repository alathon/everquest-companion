// levelingGuidePotential.test.mts — the Leveling guide's Major Potential view under Solo / Group /
// All (src/shared/levelingGuide.ts; owner, 2026-11-29: "they should have the same feeling, toggle for
// solo/group"): split motes over each side's hours, the drops floor per side, the ranked list, and
// rows with no split (the Developer's route before its next regeneration).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildGuide, hasUnsplitMotes, parseGuideData, rankColumn, type GuideData } from '../src/shared/levelingGuide'

const empty: GuideData = { levels: [], gold: [], motes: [], dc: [] }

const split: GuideData = {
  ...empty,
  gold: [
    ['Z', 10, 'S', 1, 100, 0],
    ['Z', 10, 'G', 2, 100, 0],
    ['Y', 10, 'G', 1, 10, 0]
  ],
  motes: [
    ['Z', 10, 4, 'S'],
    ['Z', 10, 2, 'G'],
    ['Y', 10, 5, 'G']
  ]
}

test('potential follows Solo / Group / Either: each side is its motes over its own hours', () => {
  const pot = (pick: 'S' | 'G' | 'A', minDrops?: number) => buildGuide(split, { view: 'potential', pick, by: 5, kept: true, minDrops })
  const z = (pick: 'S' | 'G' | 'A', minDrops?: number) => pot(pick, minDrops).cells.find((c) => c.zone === 'Z')
  // Either: the better side that ranks, never pooled: solo 4/hr (group's 2 motes are under 3+)
  assert.equal(z('A')?.rate, 4)
  assert.equal(z('A')?.side, 'S')
  assert.equal(z('A')?.motes, 6)
  assert.equal(z('S')?.rate, 4) // 4 over 1 h solo
  assert.equal(z('S')?.soloRate, 4)
  // the "Potential looted" floor is on the drops of the side: 2 group motes are under 3+
  assert.equal(z('G')?.ranked, false)
  assert.equal(z('A')?.groupRate, null)
  assert.equal(z('G', 0)?.rate, 1)
  assert.equal(z('G', 0)?.groupRate, 1)
})

test('potential: the winner and the S / G badge follow the pick', () => {
  const pot = (pick: 'S' | 'G' | 'A') => buildGuide(split, { view: 'potential', pick, by: 5, kept: true })
  assert.equal(pot('S').best.get('10-15')?.zone, 'Z')
  assert.equal(pot('G').best.get('10-15')?.zone, 'Y')
  assert.equal(pot('A').best.get('10-15')?.zone, 'Y') // 5/hr against 2/hr
  // the S / G badge in All, as in Levels and Gold: Y had only group time
  // the S / G badge under Either names the side shown, on every ranked cell
  assert.equal(pot('A').best.get('10-15')?.side, 'G')
  assert.equal(pot('A').cells.find((c) => c.zone === 'Z')?.side, 'S')
  assert.equal(pot('G').best.get('10-15')?.side, null)
})

test('potential: the ranked list carries solo and group rates, by the better of the two; unsplit rows rank under All only', () => {
  const t = buildGuide(split, { view: 'potential', pick: 'A', by: 5, kept: true })
  assert.deepEqual(
    rankColumn(t, '10-15', 'potential').map((c) => [c.zone, c.soloRate, c.groupRate]),
    [
      ['Y', null, 5],
      ['Z', 4, null]
    ]
  )
  const old: GuideData = { ...empty, gold: split.gold, motes: [['Z', 10, 6]] }
  assert.equal(hasUnsplitMotes(old), true)
  assert.equal(hasUnsplitMotes(split), false)
  const all = buildGuide(old, { view: 'potential', pick: 'A', by: 5, kept: true })
  assert.deepEqual(
    rankColumn(all, '10-15', 'potential').map((c) => [c.zone, c.rate, c.unsplit]),
    [['Z', 2, 6]]
  )
  assert.deepEqual(rankColumn(buildGuide(old, { view: 'potential', pick: 'S', by: 5, kept: true }), '10-15', 'potential'), [])
})

test('motes rows parse with or without the S|G split; a bad mode drops the row', () => {
  const d = parseGuideData({ motes: [['A', 10, 3], ['B', 10, 2, 'G'], ['C', 10, 2, 'X'], ['D', 10, 2, null]] })
  assert.deepEqual(d.motes, [
    ['A', 10, 3],
    ['B', 10, 2, 'G']
  ])
})
