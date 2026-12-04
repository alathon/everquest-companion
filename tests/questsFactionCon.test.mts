// A faction gate as the game judges it (owner, 2026-12-04: "i think we need something somewhere to indicate to
// people taht DIETY and RACE can lower faction and to always CON an NPC"). The export's 760 Deepwater Knights
// points read "Warmly" by the app's table; the game showed an Iksar Dubious, a Dark Elf illusion Indifferent, an
// Erudite illusion Warmly, and Inte Akera returned every SoulFire until the Erudite illusion. So: points are an
// estimate (met by points = likely, "Ready if"), the newest /con of the gate's NPC decides (confirmed, or not
// met whatever the points say). Fixtures only.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questFocus } from '../src/shared/quests/questFocus'
import {
  QUEST_FACTION_NOTE,
  questConFor,
  questConLine,
  questConMeets,
  questConsFrom,
  questConWhen,
  questGateSure,
  questPointsWords
} from '../src/shared/quests/questFactionCon'
import { questNodeMarks, questFactionSummary } from '../src/shared/quests/questMarks'
import { questFactionFold } from '../src/shared/quests/questPlanFold'
import { questStepLacks, questStepReady } from '../src/shared/quests/questReady'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import { graphEvidenceRead, sameGraphEvidence } from '../src/shared/quests/questGraphReuse'
import { EMPTY_QUEST_EVIDENCE, type QuestCon, type QuestDetailIndex } from '../src/shared/quests/types'
import { detailWith, details, entry, input, step } from './questsGraphFixtures.mts'

const Q = 'Avenger C'
const steps = [
  step({ id: 'noble', part: 'Sky', kind: 'give', text: 'Give Inte Akera the Soulfire ALONE', npc: 'Inte Akera', zone: 'The Plane of Sky', gives: [{ item: 'SoulFire' }], receives: ['Blessing of Nobility'], gate: { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly' } }),
  step({ id: 'final', part: 'Final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'Blessing of Nobility' }], receives: ['Fiery Avenger'] })
]
const allDetails: QuestDetailIndex = { ...details, [Q]: detailWith(steps) }
const quest = entry(Q, { rewards: [{ name: 'Fiery Avenger' }] })
const WARM = { 'deepwater knights': 'Warmly' }
const POINTS = { 'deepwater knights': 760 }
const TS = new Date(2026, 11, 3, 22, 22).getTime()
const con = (tier: QuestCon['tier']): Record<string, QuestCon> => questConsFrom([{ mob: 'Inte Akera', faction: tier, ts: TS }])
const build = (cons?: Record<string, QuestCon>) =>
  buildQuestGraph(
    input([quest], {
      details: allDetails,
      progress: { ticks: {}, plan: [], pins: [] },
      evidence: { ...EMPTY_QUEST_EVIDENCE, held: { soulfire: 1 }, standings: WARM, standingPoints: POINTS, ...(cons === undefined ? {} : { cons }) }
    })
  )
const GATE = 'g:Deepwater Knights:Warmly'
const NOBILITY = 'i:blessing of nobility'
const focusOf = (g: ReturnType<typeof build>, key: string) => questFocus(must(g.byKey, key), { byKey: g.byKey, standings: WARM, details: allDetails })

test('the pure words: points as an estimate, the con line in the game\'s own phrase, the tier compare', () => {
  assert.equal(questPointsWords(760, 'Warmly'), '760 points (≈ Warmly before race/deity)')
  assert.equal(questPointsWords(undefined, 'Warmly'), 'Warmly')
  assert.equal(questConWhen(TS), 'Dec 3 22:22')
  const c = must(new Map(Object.entries(con('indifferent'))), 'inte akera')
  assert.equal(questConLine(c), 'Your /con: Inte Akera regards you indifferently (Dec 3 22:22)')
  assert.equal(questConLine(c, 'Warmly'), 'Your /con: Inte Akera regards you indifferently (Dec 3 22:22) · below Warmly: not ready')
  assert.equal(questConMeets({ tier: 'warmly' }, 'Warmly'), true)
  assert.equal(questConMeets({ tier: 'ally' }, 'Kindly'), true)
  assert.equal(questConMeets({ tier: 'amiably' }, 'Warmly'), false)
  assert.equal(questConMeets({ tier: 'amiably' }, 'Amiable'), true)
  // the newest con of the gate's NPCs; a name the ring does not hold is none
  const two = questConsFrom([
    { mob: 'Inte Akera', faction: 'dubious', ts: 1 },
    { mob: 'Inte Akera', faction: 'warmly', ts: 2 }
  ])
  assert.equal(questConFor(two, ['Nobody', 'inte akera'])?.tier, 'warmly')
  assert.equal(questConFor(two, ['Nobody']), undefined)
})

test('760 points and no /con: the gate is met but only likely; the step reads "Ready if" its /con agrees', () => {
  const g = build()
  const gate = must(g.byKey, GATE)
  assert.equal(gate.state, 'met')
  assert.equal(questGateSure(gate), 'likely')
  assert.equal(gate.evidence?.points, 760)
  const f = focusOf(g, NOBILITY)
  assert.equal(f.status.tone, 'unknown')
  assert.equal(f.status.text, 'Ready if: your /con of Inte Akera shows Warmly or better (Deepwater Knights: 760 points (≈ Warmly before race/deity))')
  assert.equal(f.factionNote, QUEST_FACTION_NOTE)
  assert.equal(f.cons, undefined)
  // the gate's own block: likely, with the NPC to /con
  assert.equal(focusOf(g, GATE).status.text, 'Likely met: 760 points (≈ Warmly before race/deity); /con Inte Akera to confirm')
  assert.equal(focusOf(g, GATE).inputs[0]?.tally, 'you: 760 points (≈ Warmly before race/deity)')
  // the overlay keeps the step (an unknown is not a known lack), and the lack says "likely"
  const lacks = questStepLacks(must(g.byKey, NOBILITY), g, WARM)
  assert.equal(lacks.length, 1)
  assert.equal(lacks[0]?.likely, true)
  assert.equal(questStepReady(lacks), true)
  assert.equal(questNodeLog(gate, undefined).text, 'Your standing: 760 points (≈ Warmly before race/deity) (faction dump); /con the NPC to confirm')
})

test('a /con below the tier (Iksar, Dubious; Dark Elf illusion, Indifferent): not met whatever the points say', () => {
  for (const tier of ['dubious', 'indifferent'] as const) {
    const g = build(con(tier))
    const gate = must(g.byKey, GATE)
    assert.equal(gate.state, 'todo')
    assert.equal(must(g.byKey, NOBILITY).state, 'todo', 'the step must not read Ready')
    const f = focusOf(g, NOBILITY)
    assert.equal(f.status.tone, 'blocked')
    assert.match(f.status.text, /^Can't yet: needs Deepwater Knights Warmly \(your \/con: (dubious|indifferent)\)/)
    assert.match(f.cons?.[0] ?? '', / · below Warmly: not ready$/)
    // the plan's need lists it, with the con as the player's side
    const marks = questNodeMarks(must(g.byKey, NOBILITY), g, WARM)
    assert.equal(marks.needs[0]?.state, 'unmet')
    const fold = questFactionFold(questFactionSummary({ g, quests: [quest], details: allDetails, standings: WARM, who: 'This plan' }))
    assert.equal(fold.unmet[0]?.you, `your /con: ${tier}`)
  }
})

test('a /con at the tier (Erudite illusion, Warmly) is the only confirmed: plain Ready, the gate "Met (your /con)"', () => {
  const g = build(con('warmly'))
  const gate = must(g.byKey, GATE)
  assert.equal(gate.state, 'met')
  assert.equal(questGateSure(gate), 'confirmed')
  assert.equal(must(g.byKey, NOBILITY).state, 'ready')
  const f = focusOf(g, NOBILITY)
  assert.deepEqual(f.status, { tone: 'ready', text: 'Ready', all: [] })
  assert.deepEqual(f.cons, ['Your /con: Inte Akera looks upon you warmly (Dec 3 22:22)'])
  assert.equal(focusOf(g, GATE).status.text, 'Met (your /con)')
  const fold = questFactionFold(questFactionSummary({ g, quests: [quest], details: allDetails, standings: WARM, who: 'This plan' }))
  assert.equal(fold.allMet, 'The one faction need is met.')
})

test('a /con at the tier beats points below it (an illusion lifts the tier past the table)', () => {
  const g = buildQuestGraph(
    input([quest], {
      details: allDetails,
      progress: { ticks: {}, plan: [], pins: [] },
      evidence: { ...EMPTY_QUEST_EVIDENCE, held: { soulfire: 1 }, standings: { 'deepwater knights': 'Amiable' }, standingPoints: { 'deepwater knights': 300 }, cons: con('warmly') }
    })
  )
  assert.equal(must(g.byKey, GATE).state, 'met')
  assert.equal(must(g.byKey, NOBILITY).state, 'ready')
})

test('a new /con or new points rebuild the graph: the reuse check compares both by identity', () => {
  const ev = { ...EMPTY_QUEST_EVIDENCE, standings: WARM, standingPoints: POINTS, cons: con('dubious') }
  const g = build(ev.cons)
  const read = graphEvidenceRead(g, ev, (s) => s.toLowerCase())
  assert.equal(sameGraphEvidence(read, ev), true)
  assert.equal(sameGraphEvidence(read, { ...ev, cons: con('warmly') }), false)
  assert.equal(sameGraphEvidence(read, { ...ev, standingPoints: { 'deepwater knights': 800 } }), false)
})
