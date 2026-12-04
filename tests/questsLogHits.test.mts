// A logged hand-in's faction lines (owner, 2026-12-03: "it says no faction hit but i just got one when i
// turned this thing in"): carried from the turn-in row to the step's "From your log" line, and a quest's
// unpinned catalog hit the hand-in moved the same way is pinned to that step for this player only.
// The trade window itself (a kill's line 5 s later or just before a death line is not the trade's) is
// the engine's: turnins.rs tests.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { QuestEntry, TurnInEvent } from '../src/shared/types'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { handInsFrom } from '../src/shared/quests/questEvidence'
import { logFactionLine, logFactionWords, questLogPins } from '../src/shared/quests/questLogHits'
import { questFactionSummary, questMarkWords, questNodeMarks, questUnpinnedFor, unpinnedWords } from '../src/shared/quests/questMarks'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import { EMPTY_QUEST_EVIDENCE, type QuestDetailIndex, type QuestStep } from '../src/shared/quests/types'
import { entry, step } from './questsGraphFixtures.mts'

const FIERY = 'The Fiery Avenger'
const ORACLE = 'Oracle of K`Arnon'
const steps: QuestStep[] = [
  step({ id: 'book', kind: 'kill', text: 'Get the Book of Scale', npc: 'a sarnak', receives: ['Book of Scale'] }),
  step({ id: 'oracle', kind: 'give', text: 'Give the Book of Scale to the Oracle', npc: ORACLE, gives: [{ item: 'Book of Scale' }], receives: ["Miragul's Phylactery"] }),
  step({ id: 'final', kind: 'give', text: 'Give the phylactery to Irontoe', npc: 'Irontoe Brewmaster', gives: [{ item: "Miragul's Phylactery" }], receives: ['Fiery Avenger'] })
]
const fiery: QuestEntry = entry(FIERY, {
  giver: 'Irontoe Brewmaster',
  rewards: [{ name: 'Fiery Avenger' }],
  factions: [
    { name: 'Oracle of Marud', up: false, amount: -10 },
    { name: ORACLE, up: true, amount: 10 },
    { name: 'Gem Choppers', up: false }
  ]
})
const details: QuestDetailIndex = { [FIERY]: { steps, stepsFrom: 'checklist' } }

/** The owner's trade, 2026-12-03 21:51:51, as the engine's turn-in row carries it. */
const HANDED = Date.UTC(2026, 11, 3, 21, 51, 51)
const oracleTrade: TurnInEvent = {
  ts: HANDED,
  npc: ORACLE,
  items: ['Book of Scale'],
  given: [{ item: 'Book of Scale', count: 1 }],
  factions: [
    { faction: ORACLE, up: true, amount: 10 },
    { faction: 'Oracle of Marud', up: false, amount: -10 }
  ]
}

const key = (s: string): string => s.toLowerCase()

function graph(turnIns: TurnInEvent[], since?: number) {
  return buildQuestGraph({
    quests: [fiery],
    catalog: (p) => (p === FIERY ? fiery : undefined),
    details,
    items: {},
    npcs: {},
    evidence: { ...EMPTY_QUEST_EVIDENCE, handIns: handInsFrom(turnIns, key) },
    progress: { ticks: {}, plan: [FIERY], pins: [], ...(since === undefined ? {} : { since: { [FIERY]: since } }) }
  })
}

const oracleNode = (g: ReturnType<typeof graph>) => {
  const n = g.nodes.find((x) => x.step?.id === 'oracle')
  assert.ok(n)
  return n
}

test('a hand-in carries its trade faction lines; a row with none has no field', () => {
  const [h] = handInsFrom([oracleTrade], key)
  assert.deepEqual(h?.factions, oracleTrade.factions)
  const [plain] = handInsFrom([{ ...oracleTrade, factions: undefined }], key)
  assert.equal(plain !== undefined && 'factions' in plain, false)
})

test('the step panel says the hand-in and what it moved, in the marks wording', () => {
  const n = oracleNode(graph([oracleTrade]))
  assert.equal(n.why, 'handIn')
  const line = questNodeLog(n, undefined)
  assert.equal(line.text, `Handed in to ${ORACLE}`)
  assert.equal(line.ts, HANDED)
  assert.equal(logFactionLine(line.factions), 'Faction: Oracle of K`Arnon +10, Oracle of Marud -10')
  assert.equal(logFactionWords({ faction: 'High Guard of Erudin', up: true }), 'High Guard of Erudin (already maxed)')
  assert.equal(logFactionLine(undefined), '')
  const quiet = oracleNode(graph([{ ...oracleTrade, factions: undefined }]))
  assert.equal(questNodeLog(quiet, undefined).factions, undefined, 'a trade that moved nothing says nothing more')
})

test('an unpinned catalog hit the hand-in moved is pinned to that step, "seen in your log"', () => {
  const g = graph([oracleTrade])
  const n = oracleNode(g)
  const m = questNodeMarks(n, g, {})
  assert.deepEqual(m.hurts, [{ faction: 'Oracle of Marud', amount: -10, fromMob: false, fromLog: true }])
  assert.deepEqual(m.helps, [{ faction: ORACLE, amount: 10, fromMob: false, fromLog: true }])
  assert.deepEqual(questMarkWords(m), ['Lowers Oracle of Marud (-10) (seen in your log)', 'Raises Oracle of K`Arnon (+10) (seen in your log)'])
  // ...and leaves the "At some step" list; the hit no log line matched stays there
  const left = questUnpinnedFor(g, fiery, details)
  assert.equal(unpinnedWords(left), 'lowers Gem Choppers')
  const s = questFactionSummary({ g, quests: [fiery], details, standings: {}, who: 'This quest' })
  assert.deepEqual(s.unpinned.map((u) => unpinnedWords(u.hits)), ['lowers Gem Choppers'])
  assert.deepEqual(s.lowers, ['Oracle of Marud', 'Gem Choppers'], 'a pinned loss still counts in what the plan lowers')
  // the quest data is untouched: the pin lives on this graph only
  assert.equal(steps[1]?.factions, undefined)
  assert.equal(oracleNode(graph([])).factions, undefined)
})

test('no pin without a hand-in, against the direction, or from a hand-in before Start over', () => {
  const none = graph([])
  assert.equal(unpinnedWords(questUnpinnedFor(none, fiery, details)), 'lowers Oracle of Marud (-10), Gem Choppers; raises Oracle of K`Arnon (+10)')
  const flipped = { ...oracleTrade, factions: [{ faction: 'Oracle of Marud', up: true, amount: 10 }] }
  assert.equal(oracleNode(graph([flipped])).factions, undefined, 'a raise does not pin a page lowering')
  const old = graph([oracleTrade], HANDED + 1000)
  assert.equal(oracleNode(old).why, undefined)
  assert.equal(oracleNode(old).factions, undefined)
})

test('a pin takes the page amount when stated, else the log; names match past spelling', () => {
  const q = { factions: [{ name: 'Gem Choppers', up: false }, { name: 'Oracle of Marud', up: false, amount: -25 }] }
  const pins = questLogPins(q, steps, [
    { faction: 'GemChoppers', up: false, amount: -3 },
    { faction: 'Oracle of Marud', up: false, amount: -10 }
  ])
  assert.deepEqual(pins, [
    { faction: 'Gem Choppers', up: false, amount: -3, from: 'log' },
    { faction: 'Oracle of Marud', up: false, amount: -25, from: 'log' }
  ])
})
