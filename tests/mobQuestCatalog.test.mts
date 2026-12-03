// A mob page's quest chip opens the Quests tab only for a quest the local catalog states (audit
// 2026-12-03, new-tabs cross-links): `localMobQuests` marks each of its uses `catalog`, and each such
// use names a page the catalog (the Quests tab's own list) holds. A property over the committed data.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json' with { type: 'json' }
import type { QuestData } from '../src/shared/types.ts'
import { localMobQuests, markCatalogQuests } from '../src/main/mobLookupLocal.ts'

const quests = (questsJson as unknown as QuestData).quests
const pages = new Set(quests.map((q) => q.page))

test('every quest the catalog ties to a mob is marked catalog and names a catalog page', () => {
  const npcs = [...new Set(quests.flatMap((q) => q.relatedNpcs ?? []))].slice(0, 400)
  assert.ok(npcs.length > 0, 'the catalog names related NPCs')
  let seen = 0
  for (const npc of npcs) {
    for (const use of localMobQuests(npc) ?? []) {
      seen++
      assert.equal(use.catalog, true, `${npc}: ${use.quest}`)
      assert.ok(use.page !== undefined && pages.has(use.page), `${npc}: ${use.quest} -> ${String(use.page)}`)
    }
  }
  assert.ok(seen > 0)
})

test("a mob page's own quest link is marked catalog only when the catalog holds that page", () => {
  const known = quests[0].page
  const out = markCatalogQuests([{ quest: 'Shown name', page: known }, { quest: 'No Such Quest Page 2026' }])
  assert.equal(out[0].catalog, true)
  assert.equal(out[1].catalog, undefined)
})
