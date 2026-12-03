// A step's quiet note (`QuestStep.note`, the data lane's tip that is no danger): it reaches the graph
// node, the mark model gives it a small neutral "i" (its own round shape in the legend), its words join
// the hovers last, and it is never marked (no bar, no stripe, no "loud" state, not a danger).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { marksAny, marksLoud, NO_MARKS, questMarkBadges, questMarkLines, questMarkWords, questNodeMarks } from '../src/shared/quests/questMarks'
import { QUEST_LEGEND, QUEST_MARK_DEFAULTS, questLegendGroups } from '../src/shared/quests/questLegend'
import { buildQuestOverlayPayload, parseQuestOverlay, questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOverlayStripe } from '../src/shared/quests/questOverlayView'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestDetailIndex } from '../src/shared/quests/types'
import { details as baseDetails, input, npcs, zimel, zimelSteps, ZIMEL } from './questsGraphFixtures.mts'

const NOTE = 'Xicotl is a fast runner.'
const details: QuestDetailIndex = { ...baseDetails, [ZIMEL]: { steps: zimelSteps.map((s) => (s.id === 'xicotl' ? { ...s, note: NOTE } : s)), stepsFrom: 'checklist' } }
const g = buildQuestGraph(input([zimel], { details, progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] }, evidence: EMPTY_QUEST_EVIDENCE }))
const node = g.nodes.find((n) => n.step?.id === 'xicotl')

test('the note reaches the graph node, and only that node', () => {
  assert.equal(node?.note, NOTE)
  assert.equal(g.nodes.filter((n) => n.note !== undefined).length, 1)
})

test('the mark model: a quiet "i", words last, never marked', () => {
  assert.ok(node)
  const m = questNodeMarks(node, g, {})
  assert.equal(m.note, NOTE)
  assert.equal(marksAny(m), true)
  assert.equal(marksLoud(m), false, 'a note alone is never highlighted')
  assert.equal(questOverlayStripe(m), null, 'no stripe on the overlay row')
  assert.equal(m.danger, undefined, 'never the danger mark')
  assert.deepEqual(questMarkBadges(m).at(-1), { kind: 'note', count: 1, words: [`Note: ${NOTE}`] })
  assert.equal(questMarkWords(m).at(-1), `Note: ${NOTE}`, "the node's hover says it, last")
  assert.equal(questMarkLines(m).at(-1)?.kind, 'note', "the overlay row's card says it")
  const danger = { ...m, danger: 'kills anyone in wolf form' }
  assert.equal(questMarkBadges(danger)[0]?.kind, 'danger', 'what matters stays first')
  assert.equal(questMarkBadges(NO_MARKS).length, 0)
})

test('the legend names it with its own shape and a neutral default colour', () => {
  const e = QUEST_LEGEND.find((x) => x.id === 'note')
  assert.equal(e?.shape, 'info')
  assert.equal(new Set(QUEST_LEGEND.map((x) => x.shape)).size, QUEST_LEGEND.length, 'no two marks share a shape')
  assert.equal(QUEST_MARK_DEFAULTS.note, '#c8cdd6', 'silver, the neutral palette colour')
  assert.ok(questLegendGroups().some((gr) => gr.entries.some((x) => x.id === 'note')))
})

test('the overlay row carries it to the overlay window and back', () => {
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [] })
  const row = rows.find((r) => r.marks.note !== undefined)
  assert.equal(row?.marks.note, NOTE)
  const back = parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows })))
  assert.equal(back.rows.find((r) => r.key === row?.key)?.marks.note, NOTE)
})
