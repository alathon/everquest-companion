// An item page's own quest link opens the Quests tab when the catalog holds that page (audit
// 2026-12-03, new-tabs cross-links B2): `markCatalogUses` marks it, `opensInQuestsTab` reads the mark.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markCatalogUses, opensInQuestsTab } from '../src/shared/questCatalogUses.ts'
import type { CatalogMarkedUse as ItemQuestUse } from '../src/shared/questCatalogUses.ts'

const pages = new Set(['Aegis of Life Quest'])

test('a wiki use whose page the catalog holds opens in the Quests tab; one it lacks keeps the wiki', () => {
  const uses: ItemQuestUse[] = [
    { quest: 'Aegis of Life', page: 'Aegis of Life Quest', source: 'wiki' },
    { quest: 'Some Page Not In The Catalog', source: 'wiki' }
  ]
  const [known, unknown] = markCatalogUses(uses, pages)
  assert.equal(opensInQuestsTab(known), true)
  assert.equal(opensInQuestsTab(unknown), false)
  assert.equal(unknown, uses[1])
})

test('catalog uses always open in the Quests tab; Sky uses never', () => {
  const [cat, sky] = markCatalogUses(
    [
      { quest: 'X', source: 'quests' },
      { quest: 'Aegis of Life Quest', source: 'posky' }
    ],
    pages
  )
  assert.equal(opensInQuestsTab(cat), true)
  assert.equal(opensInQuestsTab(sky), false)
})
