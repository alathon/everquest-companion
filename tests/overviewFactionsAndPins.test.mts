// Overview widgets, second batch (owner, 2026-11-28): the Factions widget type
// (shared/factionSavedPick.ts) and "Pin to Overview" on the Loot and Timers tabs (the tab's filters
// as a new widget's settings: lootSearchFromTab, respawnPickFromTab). Plan:
// docs/community/plans/2026-11-27-overview-widgets.md, Phase 2.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultFactionSavedPick,
  factionPickChoices,
  factionPickLabel,
  factionPickView,
  normalizeFactionSavedPick,
  toggleFactionPick,
  type FactionStandingRow
} from '../src/shared/factionSavedPick'
import { lootSearchFromTab } from '../src/shared/lootSavedSearch'
import { respawnPickFromTab } from '../src/shared/respawnSavedPick'
import {
  addOverviewWidget,
  defaultOverviewLayout,
  isAddedEntry,
  normalizeOverviewLayout,
  overviewBlocks,
  overviewEntry,
  overviewEntryLabel
} from '../src/shared/overviewLayout'

function faction(name: string, standing: number, toMax = 100): FactionStandingRow {
  return { key: name.toLowerCase(), name, standing, toMax, label: 'Amiable', color: '#0a0', pct: 50 }
}

const ROWS = [faction('Kerra Isle', 900), faction('Guards of Qeynos', 1100, 0), faction('Deepwater Knights', -200)]

// ─── Factions ──────────────────────────────────────────────────────────────────────────────

test('factions: a stored pick is cleaned; names fold to their join key, each once', () => {
  assert.deepEqual(normalizeFactionSavedPick({ title: 'Kerran work', factions: ['Kerra Isle', ' kerra isle ', 7, '', 'Guards of Qeynos'] }), {
    title: 'Kerran work',
    factions: ['kerra isle', 'guards of qeynos']
  })
  assert.deepEqual(normalizeFactionSavedPick('junk'), defaultFactionSavedPick())
  assert.deepEqual(normalizeFactionSavedPick({ factions: 'Kerra Isle' }).factions, [])
})

test('factions: the widget lists the picked ones in the order ticked, and counts the ones the file lacks', () => {
  const view = factionPickView(ROWS, { title: '', factions: ['guards of qeynos', 'gone faction', 'kerra isle'] })
  assert.deepEqual(view.rows.map((r) => r.name), ['Guards of Qeynos', 'Kerra Isle'])
  assert.equal(view.missing, 1)
  assert.deepEqual(factionPickView(ROWS, defaultFactionSavedPick()), { rows: [], missing: 0 }, 'none picked shows none, never every faction')
})

test('factions: the label is the player\'s name, else how many it follows', () => {
  assert.equal(factionPickLabel({ title: '  Kerran work ', factions: [] }), 'Kerran work')
  assert.equal(factionPickLabel(defaultFactionSavedPick()), 'Factions')
  assert.equal(factionPickLabel({ title: '', factions: ['a', 'b'] }), 'Factions: 2')
})

test('factions: the picker narrows by part of the name, keeps the ticked ones, and lists a gone pick by its key', () => {
  assert.deepEqual(factionPickChoices(ROWS, [], 'KNIGHT').map((c) => c.name), ['Deepwater Knights'])
  assert.deepEqual(factionPickChoices(ROWS, ['kerra isle'], 'knight').map((c) => c.name), ['Deepwater Knights', 'Kerra Isle'])
  assert.deepEqual(factionPickChoices(ROWS, ['gone faction'], 'zzz'), [{ key: 'gone faction', name: 'gone faction' }])
  assert.equal(factionPickChoices(ROWS, [], '').length, 3)
})

test('factions: a tick joins the end; an untick leaves', () => {
  const one = toggleFactionPick(defaultFactionSavedPick(), 'kerra isle', true)
  const two = toggleFactionPick(one, 'guards of qeynos', true)
  assert.deepEqual(two.factions, ['kerra isle', 'guards of qeynos'])
  assert.deepEqual(toggleFactionPick(two, 'kerra isle', false).factions, ['guards of qeynos'])
  assert.deepEqual(toggleFactionPick(two, 'kerra isle', true).factions, ['guards of qeynos', 'kerra isle'], 'never twice')
})

test('factions: an addable type, history (draws during the replay), one column, read back through its normalizer', () => {
  const added = addOverviewWidget(defaultOverviewLayout(), 'factions', { factions: ['Kerra Isle'] }, () => 0.5)
  const e = overviewEntry(added.layout, added.id ?? '')
  assert.ok(e && isAddedEntry(e) && e.type === 'factions')
  assert.deepEqual(e.settings.factions, ['kerra isle'])
  assert.equal(e.width, 1)
  assert.equal(overviewEntryLabel(e), 'Factions: 1')
  assert.ok(overviewBlocks(added.layout, true).some((b) => b.kind === 'card' && b.id === added.id))
  assert.deepEqual(normalizeOverviewLayout(JSON.parse(JSON.stringify(added.layout))), added.layout)
  assert.ok(!defaultOverviewLayout().widgets.some(isAddedEntry), 'nobody has one until they add it')
})

// ─── Pin to Overview ───────────────────────────────────────────────────────────────────────

test('Loot pin: the search box is the item and the slice\'s zone the zone; no zone is any zone', () => {
  const s = lootSearchFromTab({ query: '  bone chips ', zoneName: 'Befallen' })
  assert.equal(s.item, 'bone chips')
  assert.equal(s.zone, 'Befallen')
  assert.equal(s.mob, '')
  assert.equal(s.title, '')
  assert.equal(lootSearchFromTab({ query: '', zoneName: null }).zone, '')
})

test('Timers pin: All zones follows every watched mob; This zone the mobs with clocks here, named after it', () => {
  const rows = [{ key: 'a gnoll pup' }, { key: 'fippy darkpaw' }, { key: 'a gnoll pup' }]
  const all = respawnPickFromTab({ scope: 'all', rows, zoneTitle: 'Qeynos Hills' })
  assert.deepEqual(all?.mobs, [])
  const here = respawnPickFromTab({ scope: 'zone', rows, zoneTitle: 'Qeynos Hills' })
  assert.deepEqual(here?.mobs, ['a gnoll pup', 'fippy darkpaw'])
  assert.equal(here?.title, 'Respawns: Qeynos Hills')
  assert.equal(respawnPickFromTab({ scope: 'zone', rows: [], zoneTitle: 'Qeynos Hills' }), null, 'an empty pick would follow every mob')
})
