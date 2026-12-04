// A faction gate whose line names no faction (scripts/sources/questGateFaction.ts): named from the page,
// else from the step's NPC's primary faction, else left unnamed; the graph merges it with the page's own
// named gate and says where the name came from. Owner 2026-12-03, The Fiery Avenger: a dashed
// "Faction / Standing: Warmly" node beside "Faction / Deepwater Knights: Warmly" ("uh, what faction?").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pageGateFactions, primaryFaction, withGateFactions, type GateNameCtx } from '../scripts/sources/questGateFaction'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questGateNameWords, questNodeTitle } from '../src/shared/quests/questGraphView'
import { needWords, questNodeMarks } from '../src/shared/quests/questMarks'
import type { QuestDetail, QuestFactionGate, QuestStep } from '../src/shared/quests/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const isFaction = (name: string): boolean => ['Deepwater Knights', 'Kerra Isle', 'High Council of Erudin', 'Coldain'].includes(name)

// The Fiery Avenger's own lines (scripts/sources/cache/quests/page-15209.wikitext, lines 31 and 48-50).
const FIERY_PAGE = [
  "'''You'll need Warmly or higher [[Deepwater Knights]] faction for the turn ins.'''",
  '{{CheckboxList}}',
  '**  Give [[Inte Akera]] the [[Soulfire]] ALONE for the [[Blessing of Nobility]]. Warmly Faction Needed',
  '**  Give [[Inte Akera]] the [[Ghoulbane]] ALONE for the [[Blessing of Sacrifice]]. Warmly Faction Needed',
  '**  Give Inte Akera the head, robe, and both blessings (TOGETHER) for the [[:Fiery Avenger]]. Warmly Faction Needed with [[Deepwater Knights]] (Highly recommend going to [[Kerra Isle]] and killing all mobs.)',
  '{{end}}'
].join('\n')

const INTE = { factions: ['Deepwater Knights', 'High Council of Erudin', 'Heretics', 'Kerra Isle'], factionAmounts: ['-750', '-112', '112', '10'] }
const ctxOf = (o: Partial<GateNameCtx> = {}): GateNameCtx => ({ stated: [], mob: () => undefined, ...o })
const warmly: QuestFactionGate = { standing: 'Warmly', text: 'Warmly Faction Needed' }
const give = (id: string, npc: string, gate?: QuestFactionGate): QuestStep => step({ id, kind: 'give', text: `Give ${npc} the ${id}`, npc, gives: [{ item: id }], ...(gate ? { gate } : {}) })

test("the page's requirement sentences name their faction: the lead line and a step line saying it", () => {
  assert.deepEqual(pageGateFactions(FIERY_PAGE, isFaction), ['Deepwater Knights'])
  // a faction-hit list, a negated line and a header row name none
  const quiet = ['* [[Deepwater Knights]] (-30)', 'You do not need Warmly [[Coldain]] faction for this.', '! Required Faction: || Warmly [[Coldain]] faction'].join('\n')
  assert.deepEqual(pageGateFactions(quiet, isFaction), [])
})

test("an NPC's primary faction is the one a kill lowers most, only when its page settles one", () => {
  assert.equal(primaryFaction(INTE), 'Deepwater Knights')
  assert.equal(primaryFaction({ factions: ['Temple of Solusek Ro', 'Shadowed Men'], factionAmounts: ['-30', '10'] }), 'Temple of Solusek Ro')
  // four at -30 (Brother Estle): no primary, and the list's first entry is not taken
  assert.equal(primaryFaction({ factions: ['Antonius Bayle', 'Guards of Qeynos', 'Knights of Thunder', 'Priests of Life', 'Bloodsabers'], factionAmounts: ['-30', '-30', '-30', '-30', '10'] }), undefined)
  // several lowered with no stated size, or a guessed one: none
  assert.equal(primaryFaction({ factions: ['A', 'B'], factionAmounts: ['-', '-30'] }), undefined)
  assert.equal(primaryFaction({ factions: ['A', 'B'], factionAmounts: ['-100?', '-30'] }), undefined)
  assert.equal(primaryFaction({ factions: ['Only'] }), 'Only')
  assert.equal(primaryFaction({ factions: ['Raised'], factionAmounts: ['10'] }), undefined)
})

test('rule a: the one faction the page names for a required standing names the gate, marked from the page', () => {
  const d: QuestDetail = detailWith([give('soulfire', 'Inte Akera', warmly), give('ghoulbane', 'Inte Akera', warmly), give('final', 'Inte Akera', { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly Faction Needed with Deepwater Knights' })])
  const out = withGateFactions(d, ctxOf({ mob: () => INTE }))
  assert.deepEqual(out.steps?.map((s) => s.gate), [
    { ...warmly, faction: 'Deepwater Knights', factionFrom: 'page' },
    { ...warmly, faction: 'Deepwater Knights', factionFrom: 'page' },
    { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly Faction Needed with Deepwater Knights' }
  ])
  // a sentence alone is enough
  const lone = withGateFactions(detailWith([give('soulfire', 'Inte Akera', warmly)]), ctxOf({ stated: ['Deepwater Knights'] }))
  assert.equal(lone.steps?.[0].gate?.faction, 'Deepwater Knights')
})

test('rule a with several factions on the page: a named gate on a step with the same NPC decides', () => {
  const d = detailWith([give('a', 'Telin', { faction: 'Faydarks Champions', standing: 'Amiable', text: 'x' }), give('b', 'Farios', { faction: 'Keepers of the Art', standing: 'Amiable', text: 'y' }), give('c', 'Telin', warmly)])
  assert.deepEqual(withGateFactions(d, ctxOf()).steps?.[2].gate, { ...warmly, faction: 'Faydarks Champions', factionFrom: 'page' })
})

test("rule b: no faction from the page, the step's NPC's primary faction, marked as inferred from that NPC", () => {
  const out = withGateFactions(detailWith([give('soulfire', 'Inte Akera', warmly)]), ctxOf({ mob: (npc) => (npc === 'Inte Akera' ? INTE : undefined) }))
  assert.deepEqual(out.steps?.[0].gate, { ...warmly, faction: 'Deepwater Knights', factionFrom: 'npc', factionNpc: 'Inte Akera' })
  // several page factions and no same-NPC gate: still rule b; the page's spelling of that faction is kept
  const two = detailWith([give('a', 'X', { faction: 'deepwater knights', standing: 'Kindly', text: 'k' }), give('b', 'Y', { faction: 'Coldain', standing: 'Kindly', text: 'c' }), give('c', 'Inte Akera', warmly)])
  assert.equal(withGateFactions(two, ctxOf({ mob: () => INTE })).steps?.[2].gate?.faction, 'deepwater knights')
})

test('still ambiguous, or no NPC: the gate stays unnamed as before; a named gate is never touched', () => {
  const tied = { factions: ['A', 'B'], factionAmounts: ['-30', '-30'] }
  const d = detailWith([give('a', 'Brother Estle', warmly), step({ id: 'b', kind: 'other', text: 'Be warmly', gate: warmly })])
  const out = withGateFactions(d, ctxOf({ mob: () => tied }))
  assert.deepEqual(out.steps?.map((s) => s.gate), [warmly, warmly])
  const named = detailWith([give('a', 'Inte Akera', { faction: 'Coldain', standing: 'Warmly', text: 'w' })])
  assert.equal(withGateFactions(named, ctxOf({ mob: () => INTE })), named)
})

test("a quest-wide gate takes the giver's primary faction, and one that repeats a named quest-wide gate goes", () => {
  const wide = (gates: QuestFactionGate[]): QuestDetail => ({ factionGates: gates })
  assert.deepEqual(withGateFactions(wide([{ standing: 'Amiable', text: 'Amiable or better' }]), ctxOf({ giver: 'Inte Akera', mob: () => INTE })).factionGates, [
    { standing: 'Amiable', text: 'Amiable or better', faction: 'Deepwater Knights', factionFrom: 'npc', factionNpc: 'Inte Akera' }
  ])
  const two = wide([{ faction: 'Coldain', standing: 'Ally', text: 'c' }, { faction: 'Deepwater Knights', standing: 'Ally', text: 'd' }, { standing: 'Ally', text: 'Ally faction is required' }])
  assert.deepEqual(withGateFactions(two, ctxOf({ giver: 'Inte Akera', mob: () => INTE })).factionGates?.map((g) => g.faction), ['Coldain', 'Deepwater Knights'])
})

// ---- the graph ---------------------------------------------------------------------------------

const Q = 'Avenger'
const named = { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly Faction Needed with Deepwater Knights' }
const fromPage = { ...warmly, faction: 'Deepwater Knights', factionFrom: 'page' as const }
const graphOf = (steps: QuestStep[], quests = [entry(Q, { giver: 'Inte Akera', rewards: [{ name: 'Fiery Avenger' }] })]) =>
  buildQuestGraph(input(quests, { details: { [Q]: detailWith(steps) } }))

test('a named gate MERGES with the page\'s own: one node, "needed" summed, the line that names it wins the words', () => {
  const g = graphOf([give('soulfire', 'Inte Akera', fromPage), give('ghoulbane', 'Inte Akera', fromPage), step({ id: 'final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'soulfire' }], receives: ['Fiery Avenger'], gate: named })])
  const gates = g.nodes.filter((n) => n.kind === 'gate')
  assert.equal(gates.length, 1)
  const [n] = gates
  assert.deepEqual([n.key, n.faction, n.standing, n.need, n.parents.length, n.factionFrom, n.text], ['g:Deepwater Knights:Warmly', 'Deepwater Knights', 'Warmly', 3, 3, 'page', named.text])
  assert.equal(questGateNameWords(n), 'Where a line names no faction, the page names Deepwater Knights for these turn-ins')
  assert.ok(questNodeTitle(n).endsWith(questGateNameWords(n) ?? '-'))
})

test("an NPC-inferred gate says so on the node and in the step's need words; a gate the line names says nothing", () => {
  const inferred = { ...warmly, faction: 'Deepwater Knights', factionFrom: 'npc' as const, factionNpc: 'Inte Akera' }
  const g = graphOf([step({ id: 'final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'x' }], receives: ['Fiery Avenger'], gate: inferred })])
  const gate = g.nodes.find((n) => n.kind === 'gate')
  assert.equal(gate?.factionNpc, 'Inte Akera')
  assert.equal(questGateNameWords(gate ?? {}), "Where a line names no faction, it is inferred from Inte Akera (the NPC's primary faction)")
  const hand = g.nodes.find((n) => n.kids.includes(gate?.key ?? ''))
  assert.ok(hand)
  const [need] = questNodeMarks(hand, g, { 'deepwater knights': 'Kindly' }).needs
  assert.equal(needWords(need), 'Needs Deepwater Knights Warmly (you: Kindly, not met; faction inferred from Inte Akera)')
  const plain = graphOf([step({ id: 'final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'x' }], receives: ['Fiery Avenger'], gate: named })])
  assert.equal(questGateNameWords(plain.nodes.find((n) => n.kind === 'gate') ?? {}), undefined)
})

test('across two quests the merged gate keeps the weaker source: an NPC guess is never hidden by a page name', () => {
  const B = 'Corruptor'
  const g = buildQuestGraph(
    input([entry(Q, { rewards: [{ name: 'Fiery Avenger' }] }), entry(B, { rewards: [{ name: 'Torrid Corruptor' }] })], {
      details: {
        [Q]: detailWith([step({ id: 'a', kind: 'give', text: 'A', npc: 'Inte Akera', gives: [{ item: 'x' }], receives: ['Fiery Avenger'], gate: fromPage })]),
        [B]: detailWith([step({ id: 'b', kind: 'give', text: 'B', npc: 'Luxio', gives: [{ item: 'y' }], receives: ['Torrid Corruptor'], gate: { ...warmly, faction: 'Deepwater Knights', factionFrom: 'npc', factionNpc: 'Luxio' } })])
      }
    })
  )
  const gates = g.nodes.filter((n) => n.kind === 'gate')
  assert.deepEqual(gates.map((n) => [n.own.length, n.factionFrom, n.factionNpc]), [[2, 'npc', 'Luxio']])
})
