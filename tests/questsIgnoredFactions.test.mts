// Plan D32: the factions the player marks don't care (the Factions tab's own set, keyed by
// `factionNameKey`) quiet a step's loss everywhere: not loud, not in "This plan lowers", not a
// faction-order conflict, still said with "(ignored)". A need is never ignored; raises are unchanged.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { caredHurts, graphNeeds, ignoreToggleKey, isIgnored, marksLoud, questFactionSummary, questGraphFactions, questGraphMarks, questMarkBadges, questMarkLines, questNodeMarks, questUnpinnedHits, unpinnedWords } from '../src/shared/quests/questMarks'
import { questOpenSteps } from '../src/shared/quests/questReady'
import { questPlanConflicts } from '../src/shared/quests/questPlan'
import { parseQuestOverlay, questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOverlayStripe } from '../src/shared/quests/questOverlayView'
import { factionNameKey } from '../src/shared/outputs/factions'
import { EMPTY_QUEST_EVIDENCE, type QuestDetailIndex, type QuestStep } from '../src/shared/quests/types'
import { details as baseDetails, input, npcs, torrid, zimel, zimelSteps, ZIMEL, TORRID } from './questsGraphFixtures.mts'

const marked: QuestStep[] = zimelSteps.map((s) => {
  if (s.id === 'willia') return { ...s, factions: [{ faction: 'Knights of Truth', up: false, amount: -5 }, { faction: 'Lady Vox', up: false, amount: -2 }] }
  if (s.id === 'xicotl') return { ...s, factions: [{ faction: 'Lady Vox', up: false }], warn: 'he summons' }
  if (s.id === 'altunic') return { ...s, factions: [{ faction: 'Lady Vox', up: true }] }
  return s
})
const details: QuestDetailIndex = { ...baseDetails, [ZIMEL]: { steps: marked, stepsFrom: 'checklist' } }
const VOX = new Set([factionNameKey('Lady Vox')])
const BOTH = new Set([factionNameKey('Lady Vox'), factionNameKey('Knights of Truth')])

function graph(quests = [zimel]) {
  return buildQuestGraph(input(quests, { details, evidence: EMPTY_QUEST_EVIDENCE }))
}
function byStep(g: ReturnType<typeof graph>, id: string) {
  const n = g.nodes.find((x) => x.step?.id === id)
  assert.ok(n, id)
  return n
}

test('the set is matched through factionNameKey, any spelling the key folds', () => {
  assert.equal(isIgnored(VOX, 'lady vox'), true)
  assert.equal(isIgnored(VOX, '  Lady Vox '), true)
  assert.equal(isIgnored(VOX, 'Lord Nagafen'), false)
  assert.equal(isIgnored(new Set(), 'Lady Vox'), false)
})

test('a loss on an ignored faction stays said, flagged and dimmed, but is not loud', () => {
  const g = graph()
  const m = questNodeMarks(byStep(g, 'willia'), g, {}, { ignored: VOX })
  assert.deepEqual(m.hurts.map((h) => [h.faction, h.ignored === true]), [['Knights of Truth', false], ['Lady Vox', true]])
  assert.ok(marksLoud(m), 'a cared loss is still loud')
  assert.match(questMarkLines(m).map((l) => l.words).join('\n'), /Lowers Lady Vox \(-2\) \(ignored\)/)
  assert.equal(questMarkLines(m).find((l) => l.faction === 'Lady Vox')?.quiet, true)
  const all = questNodeMarks(byStep(g, 'willia'), g, {}, { ignored: BOTH })
  assert.equal(marksLoud(all), false, 'every loss ignored: not loud')
  assert.equal(caredHurts(all).length, 0)
  assert.equal(questMarkBadges(all).find((b) => b.kind === 'hurts')?.quiet, true, 'the lowers icon is drawn dimmed')
  assert.equal(questMarkBadges(m).find((b) => b.kind === 'hurts')?.quiet, undefined)
})

test('a danger stays loud when its losses are ignored; raises are unchanged', () => {
  const g = graph()
  const x = questNodeMarks(byStep(g, 'xicotl'), g, {}, { ignored: VOX })
  assert.ok(marksLoud(x))
  assert.equal(questOverlayStripe(x), 'danger')
  const a = questNodeMarks(byStep(g, 'altunic'), g, {}, { ignored: VOX })
  assert.deepEqual(a.helps, [{ faction: 'Lady Vox', fromMob: false }], 'a raise carries no ignore flag')
})

test('a need is never ignored', () => {
  const g = graph()
  const knights = new Set([factionNameKey('Knights of Truth')])
  const v = questNodeMarks(byStep(g, 'valeron'), g, { 'Knights of Truth': 'Amiable' }, { ignored: knights })
  assert.deepEqual(v.needs, [{ faction: 'Knights of Truth', standing: 'Warmly', mine: 'Amiable', state: 'unmet' }])
  assert.ok(marksLoud(v))
  const s = questFactionSummary({ g, quests: [zimel], details, standings: {}, who: 'This quest', ignored: knights })
  assert.ok(s.needs.some((n) => n.faction === 'Knights of Truth'), 'the sum still says the need')
})

test('the sum leaves ignored losses out of "lowers" and lists them apart; unpinned words say (ignored)', () => {
  const g = graph()
  const s = questFactionSummary({ g, quests: [zimel], details, standings: {}, who: 'This quest', ignored: VOX })
  assert.deepEqual(s.lowers, ['Knights of Truth'])
  assert.deepEqual(s.ignoredLowers, ['Lady Vox'])
  assert.ok(!s.text.includes('Lady Vox'))
  const t = questUnpinnedHits(torrid, baseDetails[TORRID]?.steps)
  assert.equal(unpinnedWords(t, new Set([factionNameKey('Priests of Life')])), 'lowers Priests of Life (-25) (ignored), Knights of Truth (-15)')
  const none = questFactionSummary({ g, quests: [zimel], details, standings: {}, who: 'This quest' })
  assert.deepEqual(none.ignoredLowers, [])
  assert.ok(none.lowers.includes('Lady Vox'), 'with nothing ignored every loss is summed')
})

test('a loss on an ignored faction is no faction-order conflict', () => {
  const plan = [zimel, torrid]
  const g = graph(plan)
  const before = questPlanConflicts(g, plan)
  assert.ok(before.some((c) => c.faction === 'Knights of Truth'), JSON.stringify(before.map((c) => c.text)))
  const after = questPlanConflicts(g, plan, new Set([factionNameKey('Knights of Truth')]))
  assert.ok(!after.some((c) => c.faction === 'Knights of Truth'))
})

test('the graph, the open-step list and the overlay rows agree on every mark, ignored set and all', () => {
  const plan = [zimel, torrid]
  const g = graph(plan)
  const byGraph = questGraphMarks(g, {}, VOX)
  for (const s of questOpenSteps(g, {}, VOX)) assert.deepEqual(s.marks, byGraph.get(s.key), s.key)
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [], ignored: BOTH })
  const both = questGraphMarks(g, {}, BOTH)
  for (const r of rows) assert.deepEqual(r.marks, both.get(r.key), r.key)
  const willia = rows.find((r) => r.key === byStep(g, 'willia').key)
  assert.ok(willia)
  assert.equal(questOverlayStripe(willia.marks), null, 'every loss ignored: no stripe on the overlay row')
  const back = parseQuestOverlay(JSON.stringify({ loaded: true, plan: 2, rows: [willia] })).rows[0]
  assert.equal(questOverlayStripe(back?.marks ?? willia.marks), null, 'the flag survives the trip to the overlay window')
  const plain = questNodeMarks(byStep(g, 'willia'), g, {}, { needed: graphNeeds(g) })
  assert.ok(plain.hurts.every((h) => h.ignored === undefined), 'no set: nothing flagged (every existing caller holds)')
})

test('the plan factions list names each faction once, sorted', () => {
  const names = questGraphFactions(graph([zimel, torrid]), [zimel, torrid])
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)))
  assert.ok(names.includes('Lady Vox') && names.includes('Knights of Truth') && names.includes('Priests of Life'))
  assert.equal(new Set(names.map(factionNameKey)).size, names.length)
})

test('a run-together page spelling matches the Factions tab key, both ways', () => {
  const tab = new Set([factionNameKey('Temple of Solusek Ro')])
  assert.equal(isIgnored(tab, 'TempleofSolusekRo'), true)
  assert.equal(isIgnored(new Set([factionNameKey('The Freeport Militia')]), 'FreeportMilitia'), true)
  assert.equal(isIgnored(new Set([factionNameKey('Knights of Truth')]), 'GuardsofQeynos +'), false)
  // a click on the page spelling writes the tab's key when the tab knows it, and clears that key again
  assert.equal(ignoreToggleKey('TempleofSolusekRo', new Set(), ['temple of solusek ro']), 'temple of solusek ro')
  assert.equal(ignoreToggleKey('TempleofSolusekRo', tab, []), 'temple of solusek ro')
  assert.equal(ignoreToggleKey('Lady Vox', new Set(), []), factionNameKey('Lady Vox'))
  // an alias spelling is stored under the faction it stands for, the key the Factions tab has a row for
  assert.equal(ignoreToggleKey('Coalition of TradeFolk III', new Set(), []), 'coalition of tradefolk underground')
  assert.equal(ignoreToggleKey('Coalition of TradeFolk III', new Set(), ['coalition of tradefolk iii', 'coalition of tradefolk underground']), 'coalition of tradefolk underground')
  assert.equal(ignoreToggleKey('Coalition of TradeFolk III', new Set(), ['coalition of tradefolk iii']), 'coalition of tradefolk underground')
})
