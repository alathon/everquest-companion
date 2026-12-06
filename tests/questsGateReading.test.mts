// A faction gate read ONE way (owner, 2026-12-05, The Torrid Corruptor graph: "why are these faction items not auto
// checked?": "Faction · Heretics: Warmly · You: Ally" and "Faction · Dismal Rage: Kindly · You: Ally" sat unticked).
// Every gate of the quest took Luxio Nulsis's 16:33 /con (Dubious): the final hand-in to Luxio is a parent of each
// "do first" gate, and a /con of a parent's NPC decided the gate whatever faction that NPC is; then the owner maxed
// Dismal Rage with hand-ins at 16:35-16:46 and the 16:33 /con still decided it. The line read the Factions rows
// ("You: Ally"), the state read the /con. Now one reading (questFactionCon.ts `questGateReading`): a /con speaks for
// its NPC's own faction, and only until the log shows that faction move in a trade; the node's state, its line, the
// Factions panel's split, the marks and the overlay all read it. The real pack, the owner's faction dump (three
// rows of it), his /con lines and the engine's turn-in rows from his log (parity over the Dec 5 session slice).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import type { QuestEntry } from '../src/shared/types'
import type { TurnInEvent } from '../src/shared/turnInEvent'
import { parseFactionsDump } from '../src/shared/outputs/factions'
import { applyEvidence } from '../src/shared/factionLog'
import { factionTier } from '../src/renderer/src/features/factions/factionTiers'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey, standingsFrom } from '../src/shared/quests/questEvidence'
import {
  questConsFrom,
  questFactionMovedAt,
  questGateNpcs,
  questGateReading,
  questGateReadingOf,
  questGateSure,
  questGateYouLine,
  questNpcFaction
} from '../src/shared/quests/questFactionCon'
import { gateNeedState, questNodeMarks } from '../src/shared/quests/questMarks'
import { questFactionsPanel } from '../src/shared/quests/questPageView'
import { questFocus } from '../src/shared/quests/questFocus'
import { questKidLack, questStepLacks, questStepReady } from '../src/shared/quests/questReady'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import type { QuestEvidence } from '../src/shared/quests/types'

/** The owner's `/outputfile faction` (Drywrought_oggok-WAR-Factions.txt, Dec 5 00:43), the rows this quest reads. */
const DUMP = ['ID\tName\tStandingValue\tPointsToMax', '221\tBloodsabers\t2000\t0', '265\tHeretics\t2000\t0', '271\tDismal Rage\t-213\t2213', '106\tPixies of Faydwer\t0\t2000'].join('\n')

/** His log's times, read as local time (as the log is; the con line prints them back the same in any zone). */
const AT = (d: number, h: number, m: number, s: number): number => new Date(2026, 11, d, h, m, s).getTime()

/** The Factions rows as useFactionRows.ts makes them: the dump, and the log's cap line on Dismal Rage (16:46:46,
 *  "could not possibly get any better") pinning it at its ceiling. */
function factionRows(): { name: string; key: string; standing: number }[] {
  return parseFactionsDump(DUMP).map((r) => {
    const cap = r.name === 'Dismal Rage' ? applyEvidence(r.standing, r.standing + r.toMax, { name: r.name, cap: 'high', sum: 0, hits: 12 }, true).value : r.standing
    return { name: r.name, key: r.name.toLowerCase(), standing: cap }
  })
}

/** His /con lines: Lord Grimrot "regards you as an ally" 15:20:24, Luxio Nulsis "glowers at you dubiously" 16:33:21. */
const CONS = questConsFrom([
  { mob: 'Lord Grimrot', faction: 'ally', ts: AT(5, 15, 20, 24) },
  { mob: 'Luxio Nulsis', faction: 'dubious', ts: AT(5, 16, 33, 21) }
])

/** The engine's turn-in rows for his Xelha Nevagon hand-ins after that /con (two of the eight). */
const XELHA: TurnInEvent[] = [
  { ts: AT(5, 16, 35, 26), npc: 'Xelha Nevagon', items: ['Bone Chips'], given: [{ item: 'Bone Chips', count: 200 }], factions: [{ faction: 'Dismal Rage', up: true, amount: 250 }, { faction: 'Knights of Truth', up: false, amount: -50 }, { faction: 'Opal Darkbriar', up: true, amount: 250 }] },
  { ts: AT(5, 16, 46, 46), npc: 'Xelha Nevagon', items: ['Bone Chips'], given: [{ item: 'Bone Chips', count: 100 }], factions: [{ faction: 'Dismal Rage', up: true }, { faction: 'Knights of Truth', up: false, amount: -25 }, { faction: 'Opal Darkbriar', up: true }] }
]

function evidence(turnIns: TurnInEvent[]): QuestEvidence {
  const rows = factionRows()
  return buildQuestEvidence({
    held: {},
    turnIns,
    loot: [],
    standings: standingsFrom(rows.map((r) => ({ name: r.name, tier: factionTier(r.standing) }))),
    standingPoints: Object.fromEntries(rows.map((r) => [r.key, r.standing])),
    cons: CONS,
    itemKey: questCountKey
  })
}

const real: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const full = hydrateQuestPack(real)
const cat = new Map<string, QuestEntry>(real.quests.map((x) => [x.page, x as QuestEntry]))
const TORRID = must(cat, 'The Torrid Corruptor')
const graphOf = (ev: QuestEvidence): QuestGraph =>
  buildQuestGraph({ quests: [TORRID], catalog: (p) => cat.get(p), details: full.details, items: full.items, npcs: full.npcs, evidence: ev, options: { countKey: questCountKey } })

const HERETICS = 'g:Heretics:Warmly'
const DISMAL = 'g:Dismal Rage:Kindly'
const BLOOD = 'g:Bloodsabers:Kindly'
const ROOT = 'r:The Torrid Corruptor'

test('a /con speaks for its NPC\'s own faction: the final hand-in to Luxio is no Heretics or Bloodsabers NPC', () => {
  const g = graphOf(evidence(XELHA))
  const npcsOf = (key: string): string[] => {
    const n = must(g.byKey, key)
    return questGateNpcs(n, n.parents.map((k) => must(g.byKey, k)))
  }
  // each "do first" gate hangs under the final hand-in too; the page's receipts say whose faction each NPC is
  assert.ok(must(g.byKey, HERETICS).parents.includes(ROOT))
  assert.equal(questNpcFaction(must(g.byKey, ROOT)), 'Dismal Rage', "Luxio's hand-in raises Dismal Rage most")
  assert.deepEqual(npcsOf(HERETICS), ['Jotayi Ibupran'])
  assert.deepEqual(npcsOf(BLOOD), ['Lord Grimrot'])
  assert.deepEqual(npcsOf(DISMAL), ['Luxio Nulsis'])
  // a kill's mob hits: the faction it lowers most (Lord Grimrot's kill: Bloodsabers -915)
  assert.equal(questNpcFaction({ factions: [{ faction: 'Bloodsabers', up: false, amount: -915, from: 'mob' }, { faction: 'Priests of Life', up: true, amount: 220, from: 'mob' }] }), 'Bloodsabers')
  // no stated amounts and two raises: nobody's, so the NPC still counts for any gate
  assert.equal(questNpcFaction({ factions: [{ faction: 'A', up: true }, { faction: 'B', up: true }] }), undefined)
})

test('the owner\'s screen, fixed: all three gates met; each line says what read it', () => {
  const g = graphOf(evidence(XELHA))
  const blood = must(g.byKey, BLOOD)
  const heretics = must(g.byKey, HERETICS)
  const dismal = must(g.byKey, DISMAL)
  // Bloodsabers: his /con of Lord Grimrot (ally), confirmed
  assert.equal(blood.state, 'met')
  assert.equal(questGateSure(blood), 'confirmed')
  assert.equal(blood.lines[2], 'Your /con: Ally')
  // Heretics: Jotayi was not conned (in the ring), so the dump's 2000 points: Ally, likely
  assert.equal(heretics.state, 'met')
  assert.equal(questGateSure(heretics), 'likely')
  assert.equal(heretics.lines[2], 'You: Ally')
  // Dismal Rage: the 16:33 /con came before the 16:35-16:46 hand-ins moved it: set aside, the points read it
  assert.equal(dismal.state, 'met')
  assert.equal(questGateSure(dismal), 'likely')
  assert.equal(dismal.lines[2], 'You: Ally')
  assert.equal(dismal.evidence?.con, undefined)
  assert.equal(dismal.evidence?.oldCon?.npc, 'Luxio Nulsis')
  const f = questFocus(dismal, { byKey: g.byKey, standings: evidence(XELHA).standings, details: full.details })
  assert.deepEqual(f.cons, ['Your /con: Luxio Nulsis glowers at you dubiously (Dec 5 16:33) · Dismal Rage moved since: /con again'])
  assert.equal(f.status.text, 'Likely met: 2000 points (≈ Ally before race/deity); /con Luxio Nulsis to confirm')
  // the Factions panel: nothing listed, "All 3 met"; Bloodsabers sure
  const ev = evidence(XELHA)
  const p = questFactionsPanel([TORRID], full.details, ev.standings, { ignored: () => false, read: questGateReadingOf(ev, g) })
  assert.deepEqual(p.listed, [])
  assert.deepEqual(p.met.map((r) => [r.gate.faction, r.have, r.sure === true]), [
    ['Heretics', 'Ally', false],
    ['Bloodsabers', 'Ally', true],
    ['Dismal Rage', 'Ally', false]
  ])
  // the final hand-in's marks need nothing; the overlay keeps it, "Ready if" its /con agrees
  assert.deepEqual(questNodeMarks(must(g.byKey, ROOT), g, ev.standings).needs, [])
  const lacks = questStepLacks(must(g.byKey, ROOT), g, ev.standings).filter((l) => l.kind === 'standing')
  assert.ok(lacks.every((l) => l.likely === true))
})

test('a /con that still stands below the need: not met, and the line says the /con, never a plain "You: Ally"', () => {
  const ev = evidence([])
  const g = graphOf(ev)
  const dismal = must(g.byKey, DISMAL)
  assert.equal(dismal.state, 'todo')
  assert.equal(dismal.lines[2], 'Your /con: Dubious')
  const p = questFactionsPanel([TORRID], full.details, ev.standings, { ignored: () => false, read: questGateReadingOf(ev, g) })
  assert.deepEqual(p.listed.map((r) => [r.gate.faction, r.met, r.you]), [['Dismal Rage', false, 'your /con: dubious']])
  assert.equal(p.summary.text, '1 need not met')
  const lack = questKidLack(dismal, ev.standings)
  assert.equal(lack?.label, 'Dismal Rage Kindly (your /con: dubious)')
  assert.equal(lack?.unknown, undefined, 'a known lack: the overlay holds the hand-in back')
  assert.equal(questStepReady(questStepLacks(must(g.byKey, ROOT), g, ev.standings)), false)
})

test('one rule: every gate\'s line, state, panel row, need mark and overlay lack agree, with and without the trades', () => {
  for (const ev of [evidence(XELHA), evidence([]), buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })]) {
    const g = graphOf(ev)
    const read = questGateReadingOf(ev, g)
    for (const n of g.nodes.filter((x) => x.kind === 'gate')) {
      const r = questGateReading(n, questGateNpcs(n, n.parents.map((k) => must(g.byKey, k))), ev)
      const met = n.state === 'met'
      assert.equal(met, r.state === 'met', n.key)
      assert.equal(n.lines[2], questGateYouLine(r), n.key)
      const row = read({ faction: n.faction, standing: n.standing ?? '' })
      assert.equal(row.met === true, met, n.key)
      assert.equal(row.have, r.word, n.key)
      assert.equal(gateNeedState(n, r.word) === 'met', met, n.key)
      const lack = questKidLack(n, ev.standings)
      assert.equal(lack === null || lack.likely === true, met, n.key)
    }
  }
})

test('the trade index: the newest hand-in that moved a faction (a cap line counts), past spelling; a /con after it stands', () => {
  const ev = evidence(XELHA)
  assert.equal(questFactionMovedAt(ev.handIns, 'Dismal Rage'), AT(5, 16, 46, 46))
  assert.equal(questFactionMovedAt(ev.handIns, 'DismalRage'), AT(5, 16, 46, 46))
  assert.equal(questFactionMovedAt(ev.handIns, 'Heretics'), 0)
  const later = questConsFrom([{ mob: 'Luxio Nulsis', faction: 'kindly', ts: AT(5, 16, 50, 0) }])
  const r = questGateReading({ faction: 'Dismal Rage', standing: 'Kindly' }, ['Luxio Nulsis'], { ...ev, cons: later })
  assert.deepEqual([r.state, r.source, r.word], ['met', 'con', 'Kindly'])
  const same = questConsFrom([{ mob: 'Luxio Nulsis', faction: 'dubious', ts: AT(5, 16, 46, 46) }])
  assert.equal(questGateReading({ faction: 'Dismal Rage', standing: 'Kindly' }, ['Luxio Nulsis'], { ...ev, cons: same }).source, 'faction', 'the same second as the trade: set aside')
})
