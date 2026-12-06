// The Quests overlay's Next step (owner, 2026-12-05, on his overlay for The Torrid Corruptor 8/17: "am i not
// thinking, is it obvious what i need to do next from this?"). On the shipped quest data, in his state (Dark
// Reaver, Burning Soul of the Pious, Burning Soul of the Virtuous and SoulFire held): the read lines fold into
// notes unless the page makes the read required (questStepRole.ts questReadFold), the final hand-in counts all
// four things it takes (questBringSplit: a hand-in that handed an item back is its producer), the kill waits on
// the hand-in to the same NPC (questStepTree linkGiveThenKill), both loots wait on the kill, the overlay picks
// ONE Next step and numbers the rest (questOverlayTree.ts), a waiting step says on what, and no step id or
// tick key moves.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questOverlayRows, type QuestOverlayRow } from '../src/shared/quests/questOverlay'
import { questOverlayTree, questOverlayTreeView } from '../src/shared/quests/questOverlayTree'
import { questOverlayLackTag, questOverlayUnknownWord } from '../src/shared/quests/questOverlayView'
import { foldAdvice, questReadItem, questReadRequired } from '../src/shared/quests/questStepRole'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import type { QuestDetailIndex } from '../src/shared/quests/types'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { step } from './questsGraphFixtures.mts'

const REAL: QuestPackFiles = {
  details: questDetailsJson as unknown as QuestPackFiles['details'],
  items: questItemsJson as unknown as QuestPackFiles['items'],
  npcs: questNpcsJson as unknown as QuestPackFiles['npcs'],
  quests: questsJson.quests
}
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
const T = 'The Torrid Corruptor'
const HELD = { 'dark reaver': 1, 'burning soul of the pious': 1, 'burning soul of the virtuous': 1, soulfire: 1 }

function torrid(ticks: Record<string, boolean> = {}, details: QuestDetailIndex = FULL.details): QuestGraph {
  return buildQuestGraph({ quests: [must(CAT, T)], catalog: (p) => CAT.get(p), details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([T]), progress: { ...EMPTY_QUEST_PROGRESS, plan: [T], ticks }, evidence: { ...EMPTY_QUEST_EVIDENCE, held: HELD } })
}

function overlay(ticks: Record<string, boolean> = {}, o: { ready?: boolean } = {}) {
  const g = torrid(ticks)
  const rows = questOverlayRows({ graph: g, standings: {}, ticks, full: false, loading: false, npcs: FULL.npcs, recent: [] })
  const tree = questOverlayTree({ graph: g, quests: [{ page: T, name: T }], rows })
  return { g, rows, view: questOverlayTreeView(tree, rows, { ready: o.ready ?? false, focus: false }) }
}

const byVerb = (rows: readonly QuestOverlayRow[], start: string): QuestOverlayRow => {
  const r = rows.find((x) => x.verb.startsWith(start))
  assert.ok(r, `a row starting "${start}"`)
  return r
}
const PIOUS_READ = 'Right-click the Burning Soul of the Pious to get the text.'
const GRIMROT = 'Give Dark Reaver + Burning Soul of the Pious to Lord Grimrot'

test('a read line: the item it reads, and whether the page makes the read required', () => {
  assert.equal(questReadItem('Right-click the Burning Soul of the Pious to get the text.'), 'Burning Soul of the Pious')
  assert.equal(questReadItem('Right-click the Burning Soul of the Pious he hands you back - make sure it does not have any text'), 'Burning Soul of the Pious')
  assert.equal(questReadItem('Click the lever to open the door'), undefined, 'a click with no words to read is no read')
  assert.equal(questReadItem('Loot Burning Soul of the Pestilent and right-click it to see the text'), undefined, 'a loot line stays a loot')
  const read = step({ part: 'P', kind: 'other', text: 'Right-click the Soul to get the text.' })
  const give = (text: string) => step({ part: 'P', kind: 'give', text, npc: 'Grimrot', gives: [{ item: 'Soul' }] })
  assert.equal(questReadRequired(read, 'Soul', [read, give('Give Grimrot the clicked Soul')]), true, '"the clicked Soul" makes it required')
  assert.equal(questReadRequired(read, 'Soul', [read, give('Give Grimrot the Soul')]), false)
  assert.equal(questReadRequired({ ...read, text: 'You must right-click the Soul to get the text' }, 'Soul', [read]), true, 'the line itself says so')
})

test('the read fold: an optional read is the note of the step before it; a required one stays a step; ids never change', () => {
  const kill = step({ id: 'kill', part: 'P', kind: 'kill', text: 'Kill Hayle', npc: 'Hayle', receives: ['Soul'] })
  const read = step({ id: 'read', part: 'P', kind: 'other', text: 'Right-click the Soul to get the text.' })
  const give = step({ id: 'give', part: 'P', kind: 'give', text: 'Give Grimrot the Soul', npc: 'Grimrot', gives: [{ item: 'Soul' }] })
  const back = step({ id: 'back', part: 'P', kind: 'other', text: 'Right-click the Soul he hands you back - make sure it has no text' })
  const f = foldAdvice([kill, read, give, back])
  assert.deepEqual(f.steps.map((s) => s.id), ['kill', 'give'], 'both reads leave the steps')
  assert.equal(f.steps[0]?.note, 'Right-click the Soul to get the text.', 'the read rides the step that got the item')
  assert.equal(f.steps[1]?.note, 'Right-click the Soul he hands you back - make sure it has no text', 'the check rides the hand-in that handed it back')
  const clicked = foldAdvice([kill, read, { ...give, text: 'Give Grimrot the clicked Soul' }])
  assert.deepEqual(clicked.steps.map((s) => s.id), ['kill', 'read', 'give'], 'a read the page makes required is an act: it stays')
  assert.deepEqual(foldAdvice([kill, { ...read, role: 'action' as const }, give]).steps.map((s) => s.id), ['kill', 'read', 'give'], "an AI reading's own role wins")
})

test("The Torrid Corruptor on the shipped data: the Pious read stays (the page: \"the clicked Burning Soul\"), the other two are notes", () => {
  const g = torrid()
  const other = g.nodes.filter((n) => n.kind === 'other').map((n) => n.verb)
  assert.ok(other.includes(PIOUS_READ), 'the required read is a step')
  assert.ok(!other.some((v) => v.includes('hands you back') || v.includes('Virtuous to get the text')), other.join(' | '))
  const grimrot = g.nodes.find((n) => n.verb === GRIMROT)
  assert.match(grimrot?.note ?? '', /he hands you back - make sure it does not have any text/, 'the check is the hand-in\'s note')
  const inte = g.nodes.find((n) => n.verb.startsWith('Kill Inte Akera'))
  assert.match(inte?.note ?? '', /Right-click the Burning Soul of the Virtuous to get the text/, 'the Virtuous read is the kill\'s note')
})

test('the final hand-in counts every distinct item it takes: a hand-in that handed one back is its producer', () => {
  const { rows } = overlay()
  assert.equal(byVerb(rows, 'Give Burning Soul of the Pious + Burning Soul of the Pestilent').inHand, '2 of 4 in hand', 'Virtuous and SoulFire held; the Pious and the Pestilent come back from Grimrot and Jotayi')
  assert.equal(byVerb(rows, GRIMROT).inHand, '2 of 2 in hand')
  const g = torrid()
  assert.equal(g.nodes.find((n) => n.item === 'Dark Reaver')?.need, 1, 'the kill\'s wait on the hand-in takes nothing: Dark Reaver is still needed once')
})

test('the kill waits on the hand-in to the same NPC, and both loots wait on the kill', () => {
  const g = torrid()
  const kill = g.nodes.find((n) => n.verb === 'Kill Lord Grimrot')
  const give = g.nodes.find((n) => n.verb === GRIMROT)
  assert.ok(kill && give && kill.kids.includes(give.key), 'Kill Lord Grimrot has the hand-in under it')
  for (const loot of ['i:pestilence scythe', 'i:burning soul of the pestilent']) assert.ok(must(g.byKey, loot).kids.includes(kill.key), `${loot} waits on the kill`)
  assert.equal(kill.need, 1, 'one kill for both loots (no "Kill ×2")')
})

test('Next: the first step doable now, at the top; the rest numbered in doing order, flat, no "then" line', () => {
  const { view } = overlay()
  assert.equal(view.next?.row.verb, PIOUS_READ, 'the read the page makes required comes first')
  const steps = view.lines.filter((l) => l.kind === 'step')
  assert.deepEqual(
    steps.map((l) => `${String(l.num)} ${l.row?.verb ?? ''}`),
    [
      `1 ${GRIMROT}`,
      '2 Kill Lord Grimrot',
      '3 Loot Pestilence Scythe from Lord Grimrot',
      '4 Loot Burning Soul of the Pestilent from Lord Grimrot',
      '5 Give Pestilence Scythe + Burning Soul of the Pestilent to Jotayi Ibupran',
      '6 Give Burning Soul of the Pious + Burning Soul of the Pestilent + Burning Soul of the Virtuous + SoulFire to Luxio Nulsis'
    ]
  )
  assert.ok(!view.lines.some((l) => l.kind === 'then' || l.kind === 'repeat'), 'every step named is drawn: no "then" line, no "(shown above)"')
  assert.ok(view.lines.every((l) => l.level === 0), 'flat: the numbers carry the order')
  assert.ok(!steps.some((l) => l.row?.key === view.next?.row.key), 'the Next is not listed twice')
})

test('Next after the read is ticked: the hand-in to Lord Grimrot, with its zone and 2 of 2 in hand', () => {
  const { g } = overlay()
  const read = must(g.byKey, g.nodes.find((n) => n.verb === PIOUS_READ)?.key ?? '')
  const ticks = { [`${T}|${read.key}`]: true }
  const { view } = overlay(ticks)
  assert.equal(view.next?.row.verb, GRIMROT)
  assert.equal(view.next?.row.zone, 'The Southern Plains of Karana')
  assert.equal(view.next?.row.inHand, '2 of 2 in hand')
})

test('Ready on: the Next alone, and what it leads to on its own line (that step is held back)', () => {
  const { view } = overlay({}, { ready: true })
  assert.equal(view.next?.row.verb, PIOUS_READ)
  assert.equal(view.next?.then, GRIMROT, 'the hand-in it leads to is not drawn, so the Next names it')
  assert.ok(!view.lines.some((l) => l.kind === 'step'), 'nothing else is doable now')
})

test('a waiting step says on what: "first: <step>", "need: <item>"; the "?" says what cannot be checked', () => {
  const { rows } = overlay()
  assert.equal(questOverlayLackTag(byVerb(rows, 'Kill Lord Grimrot')), `first: ${GRIMROT}`)
  assert.equal(questOverlayLackTag(byVerb(rows, 'Loot Pestilence Scythe')), 'first: Kill Lord Grimrot')
  assert.equal(questOverlayLackTag(byVerb(rows, 'Give Burning Soul of the Pious')), '', 'the short "2 of 4 in hand" already says it')
  assert.equal(questOverlayLackTag({ lacks: [{ kind: 'item', label: 'Bat Wing 0 / 2' }, { kind: 'item', label: 'Rat Ear 1 / 2' }] }), 'need: Bat Wing +1')
  assert.equal(questOverlayUnknownWord({ lacks: [{ kind: 'coin', label: '500 platinum', unknown: true }], marks: { needs: [], hurts: [], helps: [] } }), 'coin?')
  assert.equal(questOverlayUnknownWord({ lacks: [{ kind: 'standing', label: 'Bloodsabers Kindly (you: ?)', unknown: true }], marks: { needs: [], hurts: [], helps: [] } }), 'faction?')
  assert.equal(questOverlayUnknownWord({ lacks: [], marks: { needs: [], hurts: [], helps: [] } }), '')
})

test('no step id or tick key moves: the folds and the new waits only take read lines out and add edges', () => {
  // the same data with every read line labelled an act: the graph as it was before the read fold
  const asActs: QuestDetailIndex = {}
  let reads = 0
  for (const [page, d] of Object.entries(FULL.details)) {
    asActs[page] = d.steps === undefined ? d : { ...d, steps: d.steps.map((s) => (questReadItem(s.text) !== undefined && s.kind === 'other' && s.role === undefined ? (reads++, { ...s, role: 'action' as const }) : s)) }
  }
  assert.equal(reads, 3, 'three read lines in the pack, all on The Torrid Corruptor')
  let moved = 0
  let gone = 0
  for (const quest of CAT.values()) {
    if (!FULL.details[quest.page]?.steps?.length) continue
    const build = (details: QuestDetailIndex) => buildQuestGraph({ quests: [quest], catalog: (p) => CAT.get(p), details, items: FULL.items, npcs: FULL.npcs, options: { fanOut: 1000 } })
    const now = new Set(build(FULL.details).nodes.map((n) => n.key))
    const before = new Set(build(asActs).nodes.map((n) => n.key))
    for (const k of now) if (!before.has(k)) moved++
    for (const k of before) if (!now.has(k)) gone++
  }
  assert.equal(moved, 0, 'no node key the player could have ticked is new or renamed')
  assert.equal(gone, 2, 'only the two folded read lines leave (their stored ticks stay in the store, unread)')
})
