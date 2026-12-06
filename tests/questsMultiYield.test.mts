// A step that yields several items is the node for all of them (owner, 2026-12-03, The Fiery Avenger plan
// graph: "why is head and robe split, is that because i need to do it twice?"). Since 2026-12-06 that is the
// "One step per source" switch (`combineYields`); the default draws one node per item (questsYieldSplit.test.mts). The one kill of Miragul
// drops Miragul's Robe AND Miragul's Head; the final hand-in to Inte Akera takes both. The page's hand-in
// list named the Head again, and the tree's own item list (questStepTree.ts `itemsIn`) read only a node's
// first item, so a second "Dropped / Miragul's Head" leaf fed the final too.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questBringSplit } from '../src/shared/quests/questGraphView'
import { questNodeHave } from '../src/shared/quests/questHeld'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questFocus, questFocusLine } from '../src/shared/quests/questFocus'
import { questInHand, questYieldsLine } from '../src/shared/quests/questTakes'
import { EMPTY_QUEST_EVIDENCE } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const Q = 'Miragul Q'
const ROBE = "Miragul's Robe"
const HEAD = "Miragul's Head"
const steps = [
  step({ id: 'oracle', part: 'Robe and Head', kind: 'give', text: 'Turn in Book of Scale', npc: 'Oracle of K`Arnon', gives: [{ item: 'Book of Scale' }], receives: ["Miragul's Phylactery"] }),
  step({ id: 'kill', part: 'Robe and Head', kind: 'kill', text: "Obtain Miragul's Robe and Miragul's Head by killing Miragul", npc: 'Miragul', receives: [ROBE, HEAD] }),
  step({ id: 'final', part: 'Final', kind: 'give', text: 'Give Inte Akera the head, robe and blessing', npc: 'Inte Akera', gives: [{ item: HEAD }, { item: ROBE }, { item: 'Blessing of Nobility' }], receives: ['Fiery Avenger'] })
]
// the page's own hand-in list names the Head (the real page does): it is no hand-in the tree lacks
const detail = detailWith(steps, { handIns: [{ item: 'Book of Scale' }, { item: HEAD }, { item: ROBE }, { item: 'Blessing of Nobility' }] })
const q = entry(Q, { giver: 'Inte Akera', rewards: [{ name: 'Fiery Avenger' }] })
const items = { [HEAD]: { sources: [{ kind: 'dropped' as const, from: 'Miragul', zone: 'Everfrost Peaks' }] } }
const COMBINED = { combineYields: true }
const build = (held: Record<string, number> = {}) =>
  buildQuestGraph(input([q], { details: { [Q]: detail }, items, evidence: { ...EMPTY_QUEST_EVIDENCE, held }, options: COMBINED }))
const KILL = "i:miragul's robe"

test('Miragul: one kill node stands for both items; no separate Head node; the final has one edge from it', () => {
  const g = build()
  assert.equal(g.byKey.has("i:miragul's head"), false, 'no "Dropped / Miragul\'s Head" node')
  const kill = must(g.byKey, KILL)
  assert.equal(kill.kind, 'kill')
  assert.deepEqual(kill.yields, [ROBE, HEAD])
  assert.deepEqual(kill.step, { page: Q, id: 'kill' }, 'the step keeps its node and tick key')
  const final = must(g.byKey, 'r:' + Q)
  assert.equal(final.kids.filter((k) => k === KILL).length, 1)
  assert.deepEqual(kill.parents, ['r:' + Q])
  // the final's gives are the page's own, the Head not appended a second time
  assert.deepEqual(final.gives?.map((x) => x.item), [HEAD, ROBE, 'Blessing of Nobility'])
})

test('the final hands over each item: a row per item from the one kill, each counted on its own', () => {
  const g = build({ "miragul's robe": 1 })
  const final = must(g.byKey, 'r:' + Q)
  const bring = questBringSplit(final, g.byKey).bring.filter(([k]) => k.key === KILL)
  assert.deepEqual(bring.map(([, , item]) => item), [ROBE, HEAD])
  assert.deepEqual(final.takes?.map((t) => [t.label, t.done]), [[ROBE, true], [HEAD, false], ['Blessing of Nobility', false]])
  assert.equal(questInHand(final), '1 of 3 in hand')
  // the focus block's Turn in lists the Robe, the Head and the Blessing separately, each with its own count
  const f = questFocus(final, { byKey: g.byKey, standings: {} })
  assert.deepEqual(f.inputs.map((i) => [i.name, i.tally, i.done]), [[ROBE, '1 of 1', true], [HEAD, '0 of 1', false], ['Blessing of Nobility', '0 of 1', false]])
  assert.equal(f.inputs[1]?.from, 'Kill Miragul', 'the unmet Head names the kill it comes from')
  const keys = final.takes?.map((t) => t.key) ?? []
  assert.equal(new Set(keys).size, keys.length, 'each row has its own key')
})

test("the kill's focus block reads Kill: Miragul -> Loot: both items, each with its own have / need", () => {
  const g = build({ "miragul's robe": 1 })
  const f = questFocus(must(g.byKey, KILL), { byKey: g.byKey, standings: {} })
  assert.equal(questFocusLine(f), `Kill: Miragul → Loot: ${ROBE} (1 of 1) + ${HEAD} (0 of 1)`)
  assert.deepEqual(f.outTallies, ['1 of 1', '0 of 1'])
  const done = build({ "miragul's robe": 1, "miragul's head": 1 })
  assert.equal(questFocus(must(done.byKey, KILL), { byKey: done.byKey, standings: {} }).outTallies, undefined, 'a finished step counts nothing')
})

test('the kill is held only once both items are; its hover counts each', () => {
  const robeOnly = must(build({ "miragul's robe": 1 }).byKey, KILL)
  assert.notEqual(robeOnly.state, 'held', 'the Robe alone does not finish the kill')
  assert.equal(questYieldsLine(robeOnly), `Gives: ${ROBE} 1 / 1, ${HEAD} 0 / 1`)
  assert.equal(questNodeHave(robeOnly), '', 'the node count is the item held least (0 of 1 says nothing)')
  const both = must(build({ "miragul's robe": 1, "miragul's head": 1 }).byKey, KILL)
  assert.equal(both.state, 'held')
  assert.equal(questNodeHave(both), '1 / 1')
})

test('a plan: another quest asking for the Head takes it from the kill, not from a drop node', () => {
  const other = entry('Head Q', { rewards: [{ name: 'Trophy' }] })
  const otherSteps = [step({ id: 'trophy', part: 'Only', kind: 'give', text: 'Give the Head to Bob', npc: 'Bob', gives: [{ item: HEAD }], receives: ['Trophy'] })]
  const g = buildQuestGraph(input([q, other], { details: { [Q]: detail, 'Head Q': detailWith(otherSteps) }, items, options: COMBINED }))
  assert.equal(g.byKey.has("i:miragul's head"), false)
  const trophy = must(g.byKey, 'r:Head Q')
  assert.ok(trophy.kids.includes(KILL))
  assert.deepEqual(questBringSplit(trophy, g.byKey).bring.map(([k, , item]) => [k.key, item]), [[KILL, HEAD]], 'handed over, not a prerequisite')
  assert.deepEqual([...must(g.byKey, KILL).qs].sort(), ['Head Q', Q])
})

test('a step that takes an item and hands it back keeps the item as its own input (no loop)', () => {
  const gift = [step({ id: 'dream', part: 'Only', kind: 'give', text: 'Give the gift', npc: 'Lyssiara', gives: [{ item: 'Necklace' }, { item: 'Holiday Gift' }], receives: ['Chapter VI', 'Holiday Gift'] })]
  const g = buildQuestGraph(input([entry('Dreams', { rewards: [{ name: 'Chapter VI' }] })], { details: { Dreams: detailWith(gift) } }))
  const root = must(g.byKey, 'r:Dreams')
  assert.ok(root.kids.includes('i:holiday gift'))
  assert.equal(must(g.byKey, 'i:holiday gift').kind, 'item')
})

const REAL: QuestPackFiles = {
  details: questDetailsJson as unknown as QuestPackFiles['details'],
  items: questItemsJson as unknown as QuestPackFiles['items'],
  npcs: questNpcsJson as unknown as QuestPackFiles['npcs'],
  quests: questsJson.quests
}

test('the real files: no quest graph draws a plain item node for an item one of its steps yields among others', () => {
  const full = hydrateQuestPack(REAL)
  const cat = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
  const fa = cat.get('The Fiery Avenger')
  assert.ok(fa !== undefined)
  const build1 = (quest: QuestEntry) => buildQuestGraph({ quests: [quest], catalog: (p) => cat.get(p), details: full.details, items: full.items, npcs: full.npcs, options: { fanOut: 1000, ...COMBINED } })
  const g = build1(fa)
  assert.equal(g.byKey.has("i:miragul's head"), false)
  assert.deepEqual(must(g.byKey, KILL).yields, [ROBE, HEAD])
  assert.equal(must(g.byKey, 'r:The Fiery Avenger').kids.filter((k) => k === KILL).length, 1)
  const multi = [...cat.values()].filter((quest) => (full.details[quest.page]?.steps ?? []).some((s) => (s.receives?.length ?? 0) > 1))
  for (const quest of multi) apartLeaves(build1(quest)).forEach((why) => assert.fail(`${quest.page}: ${why}`))
  assert.ok(multi.length > 50)
})

/** Plain item nodes for an item a step of the graph yields among others, unless that step takes it in and hands it back. */
function apartLeaves(g: ReturnType<typeof buildQuestGraph>): string[] {
  const made = new Map<string, string>()
  for (const n of g.nodes.filter((x) => (x.yields?.length ?? 0) > 1)) for (const y of n.yields ?? []) made.set(y.toLowerCase(), n.key)
  return g.nodes.flatMap((n) => {
    const by = n.kind === 'item' && n.step === undefined ? made.get((n.item ?? '').toLowerCase()) : undefined
    if (by === undefined) return []
    const maker = must(g.byKey, by)
    const handedBack = maker.kids.includes(n.key) && (maker.gives ?? []).some((x) => x.item.toLowerCase() === n.item?.toLowerCase())
    return handedBack ? [] : [`${n.item ?? ''} is drawn apart from ${by}`]
  })
}
