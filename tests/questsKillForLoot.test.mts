// A kill for its loot is done once the loot is had (owner, 2026-12-05: "well we don't want a kill to be a trigger if
// the real thing is the LOOT from that item. For instance i had the dark reaver from a long time ago and i didn't kill
// anything recently. if the point of a kill is for a loot, and they already have the loot, mark it complete, no?
// Exception would be if it required a kill to trigger something"). shared/quests/questState.ts `lootKillVerdict`,
// `questKillTriggers`. The rule on small graphs, then on the shipped data: The Torrid Corruptor in the owner's state
// (no kill row: the drops held), the overlay's Next and its "first:" tags, the step panel's status, and a trigger kill
// (Cleric Epic Quest: "Kill Shmendrik Lavawalker to spawn A Spirit of Flame") that still needs the log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { questFocusStatus } from '../src/shared/quests/questFocus'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, creditedKillsFrom, questCountKey } from '../src/shared/quests/questEvidence'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOverlayTree, questOverlayTreeView } from '../src/shared/quests/questOverlayTree'
import { questOverlayLackTag } from '../src/shared/quests/questOverlayView'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questKillTriggers } from '../src/shared/quests/questState'
import type { QuestEvidence, QuestHandInEvidence } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const evidence = (held: Record<string, number>, o: { handIns?: QuestHandInEvidence[]; kills?: Parameters<typeof creditedKillsFrom>[0] } = {}): QuestEvidence => ({
  ...buildQuestEvidence({ held, turnIns: [], loot: [], standings: {}, itemKey: questCountKey, ...(o.kills === undefined ? {} : { kills: creditedKillsFrom(o.kills) }) }),
  ...(o.handIns === undefined ? {} : { handIns: o.handIns })
})

// One kill, two drops each handed to its own NPC; a trigger kill whose spawn drops the head; a kill that is the point.
const Q = 'Loot Kills'
const steps = [
  step({ id: 'kill', part: 'A', kind: 'kill', text: 'Kill the Ogre Chief', npc: 'Ogre Chief' }),
  step({ id: 'tusk', part: 'A', kind: 'loot', text: 'Loot Ogre Tusk', receives: ['Ogre Tusk'] }),
  step({ id: 'belt', part: 'A', kind: 'loot', text: 'Loot Ogre Belt', receives: ['Ogre Belt'] }),
  step({ id: 'gtusk', part: 'A', kind: 'give', text: 'Give the Ogre Tusk to Ana', npc: 'Ana', gives: [{ item: 'Ogre Tusk' }], receives: ['Tusk Charm'] }),
  step({ id: 'gbelt', part: 'A', kind: 'give', text: 'Give the Ogre Belt to Bo', npc: 'Bo', gives: [{ item: 'Ogre Belt' }], receives: ['Belt Charm'] }),
  step({ id: 'shm', part: 'B', kind: 'kill', text: 'Kill the Warden to spawn A Fire Spirit', npc: 'Warden' }),
  step({ id: 'crown', part: 'B', kind: 'loot', text: 'Loot Spirit Crown from A Fire Spirit', npc: 'A Fire Spirit', receives: ['Spirit Crown'] }),
  step({ id: 'point', part: 'C', kind: 'kill', text: 'Kill the Rat King', npc: 'Rat King' }),
  step({ id: 'final', part: 'D', kind: 'give', text: 'Give both charms, the crown to Cy', npc: 'Cy', gives: [{ item: 'Tusk Charm' }, { item: 'Belt Charm' }, { item: 'Spirit Crown' }], receives: ['Reward'] })
]
const q = entry(Q, { giver: 'Cy', rewards: [{ name: 'Reward' }] })
const KILL = `s:${Q}:kill`
const TRIGGER = `s:${Q}:shm`
const POINT = `s:${Q}:point`

function graph(ev: QuestEvidence, ticks: Record<string, boolean> = {}): QuestGraph {
  return buildQuestGraph({ quests: [q], catalog: (p) => (p === Q ? q : undefined), details: { [Q]: detailWith(steps) }, items: {}, npcs: {}, evidence: ev, progress: { ticks, plan: [], pins: [] }, options: { countKey: questCountKey } })
}

test('the fixture: the loot kill feeds both drops, the trigger kill spawns the crown NPC, the point kill feeds no drop', () => {
  const g = graph(evidence({}))
  assert.deepEqual(must(g.byKey, KILL).parents.sort(), ['i:ogre belt', 'i:ogre tusk'])
  assert.deepEqual(must(g.byKey, TRIGGER).spawns, ['A Fire Spirit'])
  assert.ok(questKillTriggers(must(g.byKey, TRIGGER)))
  assert.ok(!questKillTriggers(must(g.byKey, KILL)))
  assert.ok(!must(g.byKey, POINT).parents.some((p) => must(g.byKey, p).kind === 'item'))
})

test('every drop held, no kill in the log: the kill is done, and the panel says what you have', () => {
  const n = must(graph(evidence({ 'ogre tusk': 1, 'ogre belt': 1 })).byKey, KILL)
  assert.equal(n.state, 'done')
  assert.equal(n.why, 'loot')
  assert.deepEqual(questNodeLog(n, undefined), { tone: 'ok', text: 'Done: you already have Ogre Tusk and Ogre Belt' })
})

test('one drop held, the other not yet: the kill is still to do', () => {
  assert.equal(must(graph(evidence({ 'ogre tusk': 1 })).byKey, KILL).state, 'todo')
})

test('one drop used (its hand-in seen), the other held: done, naming the one held; both used: the steps it feeds are done', () => {
  const gave = (npc: string, item: string): QuestHandInEvidence => ({ ts: 5, npc, item, count: 1 })
  const half = must(graph(evidence({ 'ogre belt': 1 }, { handIns: [gave('Ana', 'Ogre Tusk')] })).byKey, KILL)
  assert.equal(half.why, 'loot')
  assert.equal(questNodeLog(half, undefined).text, 'Done: you already have Ogre Belt')
  const both = must(graph(evidence({}, { handIns: [gave('Ana', 'Ogre Tusk'), gave('Bo', 'Ogre Belt')] })).byKey, KILL)
  assert.equal(both.state, 'done')
  assert.equal(both.why, 'parent')
})

test("the log's kill speaks first when there is one; a hand mark of not done still wins", () => {
  const ev = evidence({ 'ogre tusk': 1, 'ogre belt': 1 }, { kills: { killTs: [9], killCredit: [0], killName: [0], killNames: ['Ogre Chief'] } })
  assert.equal(must(graph(ev).byKey, KILL).why, 'kill')
  assert.equal(must(graph(evidence({ 'ogre tusk': 1, 'ogre belt': 1 }), { [`${Q}|${KILL}`]: false }).byKey, KILL).state, 'todo')
})

test('the exception: a kill that triggers a spawn stays to do with its loot held, until the log shows the kill', () => {
  const held = must(graph(evidence({ 'spirit crown': 1 })).byKey, TRIGGER)
  assert.equal(held.state, 'todo')
  assert.equal(questNodeLog(held, undefined).tone, 'dim')
  const ev = evidence({ 'spirit crown': 1 }, { kills: { killTs: [9], killCredit: [0], killName: [0], killNames: ['Warden'] } })
  assert.equal(must(graph(ev).byKey, TRIGGER).why, 'kill')
})

test('a kill that is the point (no drop after it) is never done by what you hold', () => {
  const all = evidence({ 'ogre tusk': 1, 'ogre belt': 1, 'spirit crown': 1, 'tusk charm': 1, 'belt charm': 1 })
  assert.equal(must(graph(all).byKey, POINT).state, 'todo')
})

// ---- the shipped data -------------------------------------------------------------------------------------------

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
const T = 'The Torrid Corruptor'
/** The owner's Torrid state with no kill row: the Dark Reaver from long ago, the Pious soul handed back, both drops of
 *  Lord Grimrot looted (no line of the kill or the corpse in the log the app reads). */
const OWNER = { 'dark reaver': 1, 'burning soul of the pious': 1, 'pestilence scythe': 1, 'burning soul of the pestilent': 1 }

function real(page: string, held: Record<string, number>): QuestGraph {
  return buildQuestGraph({ quests: [must(CAT, page)], catalog: (p) => CAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence: evidence(held), options: { countKey: questCountKey } })
}
const node = (g: QuestGraph, pred: (n: QuestGraphNode) => boolean, what: string): QuestGraphNode => {
  const n = g.nodes.find(pred)
  assert.ok(n, what)
  return n
}

test('The Torrid Corruptor, the owner state: Get Dark Reaver and both kills for loot are complete with no kill in the log', () => {
  const g = real(T, OWNER)
  assert.equal(node(g, (n) => n.item === 'Dark Reaver', 'Get Dark Reaver').state, 'held')
  assert.equal(node(g, (n) => n.kind === 'kill' && n.npc === 'Brother Hayle', 'Kill Brother Hayle').state, 'held', 'a kill yielding its own item reads held')
  const grimrot = node(g, (n) => n.kind === 'kill' && n.npc === 'Lord Grimrot', 'Kill Lord Grimrot')
  assert.equal(grimrot.state, 'done')
  assert.equal(questNodeLog(grimrot, undefined).text, 'Done: you already have Pestilence Scythe and Burning Soul of the Pestilent')
  assert.equal(questFocusStatus(grimrot, { byKey: g.byKey, standings: {} }).text, 'Done')
  assert.equal(node(g, (n) => n.kind === 'kill' && n.npc === 'Inte Akera', 'Kill Inte Akera').state, 'todo', 'its soul not held: still to do')
  assert.equal(real(T, { 'dark reaver': 1, 'pestilence scythe': 1 }).nodes.find((n) => n.key === grimrot.key)?.state, 'todo', 'one drop of two: still to do')
})

test("The Torrid Corruptor: the overlay's Next and its \"first:\" tags agree with the kill done", () => {
  const view = (held: Record<string, number>) => {
    const g = real(T, held)
    const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: FULL.npcs, recent: [] })
    const tree = questOverlayTree({ graph: g, quests: [{ page: T, name: T }], rows })
    return { rows, view: questOverlayTreeView(tree, rows, { ready: false, focus: false }) }
  }
  const before = view({ 'dark reaver': 1, 'burning soul of the pious': 1 })
  assert.ok(before.rows.some((r) => r.verb === 'Kill Lord Grimrot' && r.state !== 'done'), 'with no drop held the kill is a step to do')
  assert.ok(before.rows.some((r) => questOverlayLackTag(r) === 'first: Kill Lord Grimrot'), 'and the loots wait on it')
  const after = view(OWNER)
  const open = after.rows.filter((r) => r.state !== 'done')
  assert.ok(!open.some((r) => r.verb === 'Kill Lord Grimrot' || r.verb.startsWith('Loot ')), open.map((r) => r.verb).join(' | '))
  assert.ok(!open.some((r) => questOverlayLackTag(r).includes('Kill Lord Grimrot')), 'no waiting step names the kill')
  assert.notEqual(after.view.next?.row.verb, 'Kill Lord Grimrot')
  const jotayi = open.find((r) => r.verb.startsWith('Give Pestilence Scythe + Burning Soul of the Pestilent to Jotayi'))
  assert.equal(jotayi?.inHand, '2 of 2 in hand')
})

test('a trigger kill on the shipped data: Cleric Epic Quest, "Kill Shmendrik Lavawalker to spawn A Spirit of Flame", the crown held', () => {
  const g = real('Cleric Epic Quest', { 'damaged goblin crown': 1 })
  const shm = node(g, (n) => n.kind === 'kill' && n.npc === 'Shmendrik Lavawalker', 'Kill Shmendrik Lavawalker')
  assert.deepEqual(shm.spawns, ['A Spirit of Flame'])
  assert.equal(shm.state, 'todo', 'it triggers the spawn: the log must show the kill')
  assert.match(questFocusStatus(shm, { byKey: g.byKey, standings: {} }).text, /^(?!Done)/)
})

test('the pack: every kill for its loot is done once its drops are held; every trigger kill is not', () => {
  const loot: string[] = []
  const triggers: string[] = []
  for (const quest of CAT.values()) {
    if (!FULL.details[quest.page]?.steps?.length) continue
    const g0 = real(quest.page, {})
    for (const k of g0.nodes) {
      const parents = k.parents.map((p) => must(g0.byKey, p))
      if (k.kind !== 'kill' || k.item !== undefined || parents.length === 0 || !parents.every((p) => p.kind === 'item' && p.item !== undefined)) continue
      // a loot of two heads is one node yielding both: hold each
      const held = Object.fromEntries(parents.flatMap((p) => [p.item ?? '', ...(p.yields ?? [])].map((i) => [questCountKey(i), p.need])))
      const after = must(real(quest.page, held).byKey, k.key)
      const name = `${quest.page}: ${k.text ?? k.key}`
      if (questKillTriggers(k)) {
        triggers.push(name)
        assert.equal(after.state, 'todo', name)
      } else {
        loot.push(name)
        assert.equal(after.state, 'done', name)
      }
    }
  }
  for (const page of ['The Torrid Corruptor: Kill Lord Grimrot', "Miner's Cap: Smash Cleaner VII", 'Drosco the Zombie (good): Find Drosco']) assert.ok(loot.some((x) => x.startsWith(page)), page)
  assert.ok(triggers.some((x) => x.startsWith('Cleric Epic Quest: Kill Shmendrik Lavawalker')), triggers.join(' | '))
})
