// The Quests tab shows the name the game prints where the wiki item page carries an article the game does not (owner,
// 2026-12-06: "we need to work around it and make sure the quest says Shovel in our tool"). Malkil's log: "You offered 1
// Broom +4 to Vira", "You offered 1 Shovel to Vira" for the pages `A Broom` and `A Shovel`; `Shovel` is another item's
// page, so the wiki cannot change. shared/quests/questItemCard.ts `questItemGameName`, inside `questItemShownName`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questItemCardName, questItemGameName, questItemShownName } from '../src/shared/quests/questItemCard'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { givenLabel, nodeVerb } from '../src/shared/quests/questText'
import type { QuestEntry } from '../src/shared/types'

test('A Broom and A Shovel show as the game prints them; the card, the key and every other article-led name stay', () => {
  assert.equal(questItemGameName('A Broom'), 'Broom')
  assert.equal(questItemGameName('A Shovel'), 'Shovel')
  assert.equal(questItemGameName('A Bone Key'), 'A Bone Key', 'no rule: many article-led items keep the article in game')
  assert.equal(questItemGameName('Shovel'), 'Shovel')
  assert.equal(questItemShownName('A Shovel', undefined), 'Shovel')
  assert.equal(questItemCardName('A Shovel', undefined), 'A Shovel', 'the card still opens the A Shovel page, not Shovel')
  assert.equal(questCountKey('A Shovel') === questCountKey('Shovel'), false, 'held counts keep two items apart')
})

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))

test('the shipped sub-quests: the item step and the Vira hand-in say Broom and Shovel', () => {
  for (const [page, item] of [['Broom Of Trilon Quest', 'Broom'], ['Shovel Of Ponz Quest', 'Shovel']] as const) {
    const q = must(CAT, page)
    const ev = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
    const g = buildQuestGraph({ quests: [q], catalog: (p) => CAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence: ev, options: { countKey: questCountKey } })
    const leaf = g.nodes.find((n) => n.kind === 'item' && n.item === `A ${item}`)
    assert.ok(leaf, `${page}: the A ${item} step, keyed by the page's name`)
    assert.equal(leaf.lines[1], item)
    const hand = g.nodes.find((n) => n.kind === 'hand' && n.npc === 'Vira')
    assert.ok(hand)
    const verb = nodeVerb(hand, hand.kids.map((k) => must(g.byKey, k)), [], FULL.items)
    assert.match(verb, new RegExp(`\\+ ${item} \\+`), verb)
    assert.doesNotMatch(givenLabel(hand, true, FULL.items), new RegExp(`A ${item}`))
  }
})
