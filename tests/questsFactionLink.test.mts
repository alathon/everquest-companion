// A faction a quest names links to the Factions tab (audit 2026-12-03, new-tabs cross-links): the
// tab's search is handed the dump's own spelling when the dump holds the faction, matched the way the
// standing is matched, else the page's name through the alias table.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factionSearchName, standingFor } from '../src/shared/quests/questPageView.ts'

const standings = { 'Temple of Solusek Ro': 'Amiable', 'Merchants of Felwithe': 'Indifferent' }

test('a page spelling the dump holds searches the dump spelling', () => {
  assert.equal(factionSearchName(standings, 'merchants of felwithe'), 'Merchants of Felwithe')
  assert.equal(factionSearchName(standings, 'Merchants of Felwithe (Faction)'), 'Merchants of Felwithe')
})

test('an alias the dump never writes searches the dump name it stands for', () => {
  assert.equal(factionSearchName(standings, 'Temple Of Sol Ro'), 'Temple of Solusek Ro')
  assert.equal(factionSearchName({}, 'Temple Of Sol Ro'), 'Temple of Solusek Ro')
})

test('a faction the dump lacks keeps the page name, suffix off', () => {
  assert.equal(factionSearchName(standings, 'Legion of Cabilis (Faction)'), 'Legion of Cabilis')
})

test('the searched name is the one whose standing the quest page shows', () => {
  for (const page of ['merchants of felwithe', 'Temple Of Sol Ro']) {
    const name = factionSearchName(standings, page)
    assert.equal(standings[name as keyof typeof standings], standingFor(standings, page))
  }
})
