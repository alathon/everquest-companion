// A faction name as a quest page writes it, and the faction the game's own list calls it
// (src/shared/quests/questFactionNames.ts): the alias table proved row by row from committed data
// (the wiki redirect cache, the wiki's faction page, the committed faction dump fixture), the
// `(Faction)` suffix, and the lookups that read through it (factionSquash, standingFor).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { FACTION_ALIASES, questFactionName, squashFactionName } from '../src/shared/quests/questFactionNames'
import { factionSquash, isIgnored } from '../src/shared/quests/questMarks'
import { standingFor } from '../src/shared/quests/questPageView'

const DUMP = readFileSync('tests/fixtures/Drywrought_oggok-WAR-Factions.txt', 'utf8')
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split('\t')[1])
  .filter((n): n is string => n !== undefined && n !== '')
const IN_DUMP = new Set(DUMP.map(squashFactionName))

test('every alias lands on a faction of the committed dump, and its page name is none', () => {
  for (const a of FACTION_ALIASES) {
    assert.ok(IN_DUMP.has(squashFactionName(a.to)), `${a.to} is a dump faction`)
    assert.ok(!IN_DUMP.has(squashFactionName(a.from)), `${a.from} is not a dump faction`)
  }
})

test("every alias rests on its committed source: a redirect to the dump's name, or the wiki's faction page", () => {
  const redirects = (JSON.parse(readFileSync('scripts/sources/cache/redirects/redirects.json', 'utf8')) as { redirects: { from: string; to: string }[] }).redirects
  for (const a of FACTION_ALIASES.filter((x) => x.evidence === 'redirect')) {
    assert.ok(redirects.some((r) => r.from === a.from && squashFactionName(r.to) === squashFactionName(a.to)), `redirect ${a.from} -> ${a.to}`)
  }
  const page = 'scripts/sources/cache/pages/page-37958.wikitext'
  if (existsSync(page)) {
    const text = readFileSync(page, 'utf8')
    assert.match(text, /\{\{Factionpage/)
    assert.match(text, /\[\[Temple of Solusek Ro\]\]/)
  }
})

test('the page keeps its words; the faction it stands for is read through the table, the (Faction) suffix off', () => {
  assert.equal(questFactionName('Temple Of Sol Ro'), 'Temple of Solusek Ro')
  assert.equal(questFactionName('QeynosCitizen'), 'Qeynos Citizens')
  assert.equal(questFactionName('Coalition of Trade Folk Ill'), 'Coalition of Tradefolk Underground')
  assert.equal(questFactionName('Mayong Mistmoore (Faction)'), 'Mayong Mistmoore')
  // a faction the game has not yet: as written
  assert.equal(questFactionName('Legion of Cabilis'), 'Legion of Cabilis')
  assert.equal(questFactionName('True Spirit'), 'True Spirit')
})

test("the player's standing and the don't-care mark find the faction past the wiki's spelling", () => {
  const standings = { 'Temple of Solusek Ro': 'Indifferent', 'Mayong Mistmoore': 'Scowls', 'Qeynos Citizens': 'Ally', 'Knights of Truth': 'Warmly' }
  assert.equal(standingFor(standings, 'Temple Of Sol Ro'), 'Indifferent')
  assert.equal(standingFor(standings, 'Mayong Mistmoore (Faction)'), 'Scowls')
  assert.equal(standingFor(standings, 'QeynosCitizen'), 'Ally')
  assert.equal(standingFor(standings, 'KnightsofTruth'), 'Warmly')
  assert.equal(standingFor(standings, 'Legion of Cabilis'), undefined)
  assert.equal(factionSquash('Temple Of Sol Ro'), factionSquash('Temple of Solusek Ro'))
  assert.ok(isIgnored(new Set(['mayong mistmoore']), 'Mayong Mistmoore (Faction)'))
})
