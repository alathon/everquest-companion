// levelingGuideZones.test.mts — the Leveling guide's zone filters (src/shared/levelingGuideZones.ts):
// a typed name or alias finds the game's printed zone, hiding a base hides its versions, the
// wishlist index joins wiki spellings to printed names, merged versions.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  filterGuideData,
  foldZoneText,
  guideZoneNames,
  isHiddenZone,
  resolveZoneText,
  wishesFor,
  wishZoneIndex,
  zoneSuggestions
} from '../src/shared/levelingGuideZones'
import { buildGuide, routeBands, type GuideData } from '../src/shared/levelingGuide'

const data: GuideData = {
  levels: [
    ['Befallen 4 (Refined)', 12, 'S', 1, 0.2],
    ['Befallen', 13, 'S', 1, 0.25],
    ['Temple of Cazic-Thule 4 (Refined)', 40, 'G', 0.5, 0.5],
    ['The Ruins of Old Guk', 22, 'S', 1, 0.1]
  ],
  gold: [['Befallen 4 (Refined)', 12, 'S', 1, 100, 0]],
  motes: [['Befallen', 12, 3]],
  dc: []
}
const names = guideZoneNames(data)

test('the fold: lowercase, a leading "the" dropped, only letters and digits', () => {
  assert.equal(foldZoneText('The Ruins of Old Guk'), 'ruinsofoldguk')
  assert.equal(foldZoneText("  nagafen's lair "), 'nagafenslair')
})

test('names: printed names and their bases', () => {
  assert.deepEqual(names, ['Befallen', 'Befallen 4 (Refined)', 'Temple of Cazic-Thule', 'Temple of Cazic-Thule 4 (Refined)', 'The Ruins of Old Guk'])
})

test('a typed name finds the zone by its own name or any spelling zones.ts knows', () => {
  assert.deepEqual(resolveZoneText('ruins of old guk', names), { zone: 'The Ruins of Old Guk', via: null })
  assert.deepEqual(resolveZoneText('Lower Guk', names), { zone: 'The Ruins of Old Guk', via: 'Lower Guk' })
  assert.deepEqual(resolveZoneText('Cazic-Thule', names), { zone: 'Temple of Cazic-Thule', via: 'Cazic-Thule' })
  assert.equal(resolveZoneText('Kedge Keep', names), null) // a real zone, not in these numbers
  assert.equal(resolveZoneText('   ', names), null)
  const offered = zoneSuggestions(names)
  assert.ok(offered.some((o) => o.text === 'Lower Guk' && o.zone === 'The Ruins of Old Guk'))
})

test('hiding a base zone hides every version; a version hides only itself', () => {
  assert.ok(isHiddenZone('Befallen 4 (Refined)', ['Befallen']))
  assert.ok(!isHiddenZone('Befallen', ['Befallen 4 (Refined)']))
  const f = filterGuideData(data, { hidden: ['Befallen'], wishOnly: false, wishes: new Map(), merge: false })
  assert.deepEqual(
    f.levels.map((r) => r[0]),
    ['Temple of Cazic-Thule 4 (Refined)', 'The Ruins of Old Guk']
  )
  assert.deepEqual(f.gold, [])
  assert.deepEqual(f.motes, [])
  // the route follows: no hidden zone can win a level
  assert.ok(routeBands(f.levels, 'A').bands.every((b) => !b.zone.startsWith('Befallen')))
})

test('wishlist: a wiki spelling meets the printed name; only-wishlist keeps those zones', () => {
  const wishes = wishZoneIndex([
    { item: 'Ghoulbane', sources: [{ mob: 'a ghoul knight', zones: ['Lower Guk'] }] },
    { item: 'Bone Chips', sources: [{ mob: 'a skeleton', zones: ['Befallen'] }, { mob: 'a ghoul', zones: ['Lower Guk'] }] }
  ])
  assert.deepEqual(
    wishesFor('The Ruins of Old Guk', wishes).map((w) => w.item),
    ['Ghoulbane', 'Bone Chips']
  )
  assert.equal(wishesFor('Befallen 4 (Refined)', wishes).length, 1)
  assert.equal(wishesFor('Temple of Cazic-Thule', wishes).length, 0)
  const f = filterGuideData(data, { hidden: [], wishOnly: true, wishes, merge: false })
  assert.ok(f.levels.every((r) => r[0] !== 'Temple of Cazic-Thule 4 (Refined)'))
  assert.equal(f.levels.length, 3)
})

test('merged versions fold into the base zone and rank as one', () => {
  const f = filterGuideData(data, { hidden: [], wishOnly: false, wishes: new Map(), merge: true })
  const t = buildGuide(f, { view: 'levels', pick: 'A', by: 5, kept: true })
  const bef = t.cells.find((c) => c.zone === 'Befallen')
  assert.equal(bef?.amount, 2) // 12 and 13 both in 10-15, two versions summed
  assert.ok(!t.zones.includes('Befallen 4 (Refined)'))
})
