// The Factions panel, one for the quest page and the Plan (owner, 2026-12-05: "Can we somehow standardize the top
// section ..."; then "uh i thought the quest one was better than factions myself?"): the quest page's receipt rows
// and needs, summed over a plan's quests (questPageView.ts `questPlanReceiptRows`, `questPlanGateRows`), and the
// summary line that once put "Needs:" on the lowered factions' line (owner: "i've asked over and over to move the
// "Needs:" to a fresh line"). The panel itself: QuestFactCards.tsx; e2e questFactionPanelSteps.mts pins the lines
// on screen. Hand-written quests, faction names from the wiki's quest pages.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questFactionsSummary, questPlanGateRows, questPlanReceiptRows, questReceiptRows } from '../src/shared/quests/questPageView'
import type { QuestDetail } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const zimel: QuestEntry = { name: "Zimel's Blades (SoulFire)", page: "Zimel's Blades (SoulFire)", factions: [{ name: 'Knights of Truth', up: true, amount: 100 }, { name: 'Priests of Life', up: false, amount: -15 }] }
const torrid: QuestEntry = { name: 'The Torrid Corruptor', page: 'The Torrid Corruptor', factions: [{ name: 'Priests of Life', up: false, amount: -25 }, { name: 'Knights of Truth', up: false }] }
const details: Record<string, QuestDetail> = {
  [zimel.page]: { factionGates: [{ faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly with Deepwater Knights' }] },
  [torrid.page]: { factionGates: [{ faction: 'Dismal Rage', standing: 'Kindly', text: 'Kindly with Dismal Rage' }, { faction: 'Deepwater Knights', standing: 'Warmly', text: 'Warmly faction needed' }] }
}
const standings = { 'Knights of Truth': 'Amiable', 'Priests of Life': 'Indifferent', 'Dismal Rage': 'Dubious', 'Deepwater Knights': 'Ally' }

test('one quest: the rows are its own receipt, nothing summed, no per-quest amounts', () => {
  const plain = questReceiptRows(zimel, standings)
  assert.deepEqual(questPlanReceiptRows([zimel], standings), plain)
})

test("a plan: a faction moved the same way by two quests is one row, the amounts summed, each quest's kept", () => {
  const rows = questPlanReceiptRows([zimel, torrid], standings)
  const priests = rows.find((r) => r.name === 'Priests of Life')
  assert.deepEqual(priests, { name: 'Priests of Life', up: false, amount: -40, have: 'Indifferent', by: [{ page: zimel.page, amount: -15 }, { page: torrid.page, amount: -25 }] })
  // a raise and a loss of one faction stay two rows; a loss with no number has no sum
  const truth = rows.filter((r) => r.name === 'Knights of Truth')
  assert.deepEqual(truth.map((r) => [r.up, r.amount]), [[true, 100], [false, undefined]])
})

test("a plan's needs: each faction and standing once, with the quests asking it, not met first", () => {
  const gates = questPlanGateRows([zimel, torrid], details, standings)
  assert.deepEqual(gates.map((g) => [g.gate.faction, g.met, g.pages]), [
    ['Dismal Rage', false, [torrid.page]],
    ['Deepwater Knights', true, [zimel.page, torrid.page]]
  ])
  assert.deepEqual(questFactionsSummary(questPlanReceiptRows([zimel, torrid], standings), gates, () => false), { text: '1 need not met', unmet: true })
})
