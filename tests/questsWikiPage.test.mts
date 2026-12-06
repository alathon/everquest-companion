// questsWikiPage — which eqlwiki page the Quests side panels' "View <name> on wiki" opens (owner, 2026-12-05,
// on the NPC panel: "lets add view <npc name> on wiki link also"): the page our data resolved, none when it
// has none; and the link's words.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questItemWikiPage, questNpcPage, questNpcWikiPage, viewOnWikiLabel } from '../src/shared/quests/questWikiPage'
import { wikiPageUrl } from '../src/shared/wiki'
import npcs from '../src/renderer/src/data/eqlegends/questNpcs.json'
import type { QuestNpcIndex } from '../src/shared/quests/types'

test('an NPC our data resolved to another page links that page, not the name the quest wrote', () => {
  const info = { zones: ['Kithicor Forest'], page: 'A Darkweed Snake' }
  assert.equal(questNpcWikiPage('Darkweed snakes', info), 'A Darkweed Snake')
  assert.equal(wikiPageUrl(questNpcWikiPage('Darkweed snakes', info)), 'https://eqlwiki.com/A_Darkweed_Snake')
})

test('an NPC with its own mob page links its name', () => {
  assert.equal(wikiPageUrl(questNpcWikiPage('Jotayi Ibupran', { zones: ['Paineel'], level: '50' })), 'https://eqlwiki.com/Jotayi_Ibupran')
})

test('an NPC our data has no page for has no link', () => {
  assert.equal(questNpcWikiPage('a stranger', undefined), undefined)
  assert.equal(questNpcWikiPage('Someone', { noPage: true }), undefined)
})

test("the step panel's NPC page falls back to the name, even with no record (a page to create)", () => {
  assert.equal(questNpcPage('a stranger', undefined), 'a stranger')
  assert.equal(questNpcPage('Darkweed snakes', { page: 'A Darkweed Snake' }), 'A Darkweed Snake')
  assert.equal(questNpcPage('Barkeep', { page: '  ' }), 'Barkeep')
})

test('an item links the page our data resolved, none when it has no item page', () => {
  assert.equal(questItemWikiPage('Bunker Cell #1', { sources: [], page: 'Bunker Cell No 1' }), 'Bunker Cell No 1')
  assert.equal(questItemWikiPage('Froglok Head', { sources: [] }), 'Froglok Head')
  assert.equal(questItemWikiPage('Mystery Thing', { sources: [], noPage: true }), undefined)
  assert.equal(questItemWikiPage('Not In Data', undefined), undefined)
})

test('the link reads "View <name> on wiki", or "View on wiki" with no name', () => {
  assert.equal(viewOnWikiLabel('Jotayi Ibupran'), 'View Jotayi Ibupran on wiki')
  assert.equal(viewOnWikiLabel(), 'View on wiki')
  assert.equal(viewOnWikiLabel(' '), 'View on wiki')
})

test('on the committed data, every NPC with a record and no noPage gets a link, and a resolved page wins', () => {
  const index = npcs as unknown as QuestNpcIndex
  const jotayi = index['Jotayi Ibupran']
  assert.ok(jotayi !== undefined, 'Jotayi Ibupran is in the quest NPC data')
  assert.equal(questNpcWikiPage('Jotayi Ibupran', jotayi), 'Jotayi Ibupran')
  const resolved = Object.entries(index).find(([, i]) => i.page !== undefined && i.noPage !== true)
  assert.ok(resolved !== undefined, 'the data holds an NPC resolved to another page')
  assert.equal(questNpcWikiPage(resolved[0], resolved[1]), resolved[1].page)
  for (const [name, info] of Object.entries(index)) {
    if (info.noPage === true) assert.equal(questNpcWikiPage(name, info), undefined, name)
    else assert.ok(wikiPageUrl(questNpcWikiPage(name, info)) !== undefined, name)
  }
})
