// The Quests overlay's "Next" sort as a tree (owner, 2026-12-02: "I meant a tree view list, with indented
// substeps") and its This zone chip (owner: "should be able to hae a chip/button/filter for "this zone""):
// the published tree rows (shared/quests/questOverlayTree.ts) built from the List view's tree, levels and
// the "(shown above)" repeat, two planned quests sharing a step, finished sub-trees left out, and the
// overlay's view: context parents, Ready's "N not ready" lines, Focus with its ancestors, This zone with
// its no-zone count, a folded quest, a live zone change, and the payload read back old and new.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { buildQuestOverlayPayload, parseQuestOverlay, questOverlayRows, type QuestOverlayRow } from '../src/shared/quests/questOverlay'
import { questHereEmptyText, questHereTail, questNoZoneText, questOverlayTree, questOverlayTreeView, questTreePages, type QuestOverlayTreeRow } from '../src/shared/quests/questOverlayTree'
import { prunedPages, questOverlayView, questRowHere, readQuestOverlayKnobs } from '../src/shared/quests/questOverlayView'
import { applyQuestOverlayKnobs } from '../src/main/storeSkyQuestsKnob'
import type { OverlayConfig } from '../src/shared/types'
import { NO_MARKS } from '../src/shared/quests/questMarks'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import { input, torrid, zimel, ZIMEL, TORRID } from './questsGraphFixtures.mts'

function planGraph(o: { held?: Record<string, number>; ticks?: Record<string, boolean>; plan?: string[] } = {}) {
  const plan = o.plan ?? [zimel.page, torrid.page]
  const quests = [zimel, torrid].filter((q) => plan.includes(q.page))
  return buildQuestGraph(input(quests, { inPlan: new Set(plan), progress: { ...EMPTY_QUEST_PROGRESS, plan, ticks: o.ticks ?? {} }, evidence: { ...EMPTY_QUEST_EVIDENCE, held: o.held ?? {} } }))
}

function build(o: Parameters<typeof planGraph>[0] = {}, recent: string[] = []): { tree: QuestOverlayTreeRow[]; rows: QuestOverlayRow[] } {
  const g = planGraph(o)
  const plan = o.plan ?? [zimel.page, torrid.page]
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: o.ticks ?? {}, full: false, loading: false, npcs: {}, recent })
  const quests = [zimel, torrid].filter((q) => plan.includes(q.page)).map((q) => ({ page: q.page, name: q.name }))
  return { tree: questOverlayTree({ graph: g, quests, rows }), rows }
}

/** The tree's direct parent of row i (the nearest row above with a smaller depth). */
function parentOf(tree: readonly QuestOverlayTreeRow[], i: number): string | undefined {
  const d = (x: QuestOverlayTreeRow): number => x.depth ?? x.level
  for (let j = i - 1; j >= 0; j--) if (d(tree[j]) < d(tree[i])) return tree[j].key
  return undefined
}

test('the published tree: a header per planned quest, then its final hand-in, then what feeds it, indented', () => {
  const { tree } = build({ plan: [ZIMEL] })
  assert.equal(tree[0]?.kind, 'quest')
  assert.equal(tree[0]?.key, `q:${ZIMEL}`)
  assert.equal(tree[0]?.level, 0)
  assert.equal(tree[1]?.level, 1, 'the final hand-in sits one level in')
  assert.ok(tree.every((t, i) => i === 0 || t.level >= 1))
  // the champagne purchase sits under the hand-in that takes it (Tykar), deeper than it
  const buy = tree.findIndex((t) => t.key.includes("drom's champagne"))
  assert.ok(buy > 0)
  const parent = parentOf(tree, buy)
  assert.ok(parent !== undefined && parent.includes('bunker cell'), String(parent))
  assert.equal(tree[buy]?.level, (tree.find((x) => x.key === parent)?.level ?? 0) + 1, 'an only child is indented one level under its parent')
  assert.ok(tree.every((t) => t.kind !== 'step' || t.level <= 7), 'the indent is capped as the List view caps it')
  assert.ok(!tree.some((t) => t.key.startsWith('g:')), 'faction gates are the step\'s needs mark, not rows')
})

test('two planned quests sharing a step: expanded under the first, "(shown above)" under the next', () => {
  const { tree } = build()
  const quests = tree.filter((t) => t.kind === 'quest').map((t) => t.quest)
  assert.deepEqual(quests, [ZIMEL, TORRID])
  const torridAt = tree.findIndex((t) => t.key === `q:${TORRID}`)
  const repeat = tree.slice(torridAt).find((t) => t.kind === 'repeat')
  assert.ok(repeat !== undefined, "Zimel's Blades' final step repeats under The Torrid Corruptor")
  const keys = tree.filter((t) => t.kind === 'step').map((t) => t.key)
  assert.equal(keys.length, new Set(keys).size, 'each open step is drawn as a step once')
})

test('a finished sub-tree is left out as a whole (Hide complete\'s rule)', () => {
  const all = build({ plan: [ZIMEL] }).tree.length
  const held = build({ plan: [ZIMEL], held: { 'glowing sword hilt': 1 } })
  assert.equal(held.tree.length, all - 1, 'the held hilt (nothing open under it) leaves')
  const noted = build({ plan: [ZIMEL], held: { note: 1 } })
  assert.equal(noted.tree.find((t) => t.key === 'i:note'), undefined, 'a held Note covers the steps under it: the whole chain leaves')
  assert.equal(noted.tree.length, all - 7, 'Note, Sealed Note, H. K. 102 and its four inputs')
  assert.equal(noted.tree[1]?.kind, 'step', 'the open final step stays')
})

test('a step ticked here a moment ago stays, struck, in its place', () => {
  const { rows: base } = build({ plan: [ZIMEL] })
  const key = base.find((r) => r.key.includes('cloth shirt'))?.key ?? ''
  const { tree, rows } = build({ plan: [ZIMEL], ticks: { [`${ZIMEL}|${key}`]: true } }, [key])
  const at = tree.findIndex((t) => t.key === key)
  assert.ok(at > 0)
  assert.equal(tree[at]?.kind, 'step')
  assert.equal(rows.find((r) => r.key === key)?.state, 'done')
})

const row = (r: Partial<QuestOverlayRow> & { key: string }): QuestOverlayRow => ({ verb: r.key, quests: [], state: 'todo', marks: NO_MARKS, lacks: [], box: null, ...r })
const t = (key: string, level: number, kind: QuestOverlayTreeRow['kind'] = 'step', quest = 'Q'): QuestOverlayTreeRow => ({ key, kind, level, quest, ...(kind === 'step' ? {} : { verb: key }) })
const LACK = [{ kind: 'item' as const, label: 'Bat Wing 0 / 1' }]

// Q: Final <- (A <- a1, a2), (B <- b1)
const TREE = [t('q:Q', 0, 'quest'), t('Final', 1), t('A', 2), t('a1', 3), t('a2', 3), t('B', 2), t('b1', 3)]
const ROWS = [
  row({ key: 'a1', state: 'ready', zone: 'Here', hops: 0 }),
  row({ key: 'a2', lacks: LACK, zone: 'Here', hops: 0 }),
  row({ key: 'b1', state: 'ready', zone: 'Far', hops: 2 }),
  row({ key: 'A', lacks: LACK, zone: 'Here', hops: 0 }),
  row({ key: 'B', lacks: LACK }),
  row({ key: 'Final', lacks: LACK, zone: 'Far', hops: 2 })
]
const kinds = (lines: readonly { kind: string; tree: { key: string }; notReady?: number }[]): string[] => lines.map((l) => `${l.kind}:${l.tree.key}${l.notReady === undefined ? '' : `!${String(l.notReady)}`}`)

test("doing order: ONE Next at the top, then a step's feeders before it, the final hand-in last, numbered and flat", () => {
  const off = questOverlayTreeView(TREE, ROWS, { ready: false, focus: false })
  assert.equal(off.next?.row.key, 'a1', 'the first step doable now in doing order (owner 2026-12-05)')
  assert.equal(off.next?.then, undefined, 'the step it leads to (A) is drawn below: no "then" needed')
  // every step a run leads to is drawn: no "then" line at all; the Next is not listed twice
  assert.deepEqual(kinds(off.lines), ['quest:q:Q', 'step:a2', 'step:A', 'step:b1', 'step:B', 'step:Final'])
  assert.deepEqual(off.lines.filter((l) => l.kind === 'step').map((l) => l.num), [1, 2, 3, 4, 5])
  // a feeder is always above the step it feeds
  const at = (k: string): number => off.lines.findIndex((l) => l.kind === 'step' && l.tree.key === k)
  for (const [feeder, step] of [['a2', 'A'], ['A', 'Final'], ['b1', 'B'], ['B', 'Final']]) assert.ok(at(feeder) < at(step), `${feeder} above ${step}`)
  assert.ok(off.lines.every((l) => l.level === 0), 'flat: the numbers carry the order')
  assert.equal(off.lines.find((l) => l.tree.key === 'a2')?.row?.lacks.length, 1, 'a not-ready step stays in place (dimmed, "need: Bat Wing")')
})

test('Ready on: only doable steps, flat, no greyed parents; the header says how many are held back', () => {
  const v = questOverlayTreeView(TREE, ROWS, { ready: true, focus: false })
  assert.equal(v.next?.row.key, 'a1')
  assert.equal(v.next?.then, 'A', 'A is held back, so the Next says what it leads to')
  assert.deepEqual(kinds(v.lines), ['quest:q:Q!4', 'step:b1', 'then:B'])
  assert.equal(v.lines.find((l) => l.kind === 'then')?.then, 'B', 'a "then" line stays where the step it names is not drawn')
  assert.ok(v.lines.every((l) => l.level === 0), 'a flat list')
  assert.equal(v.hidden, 4, 'the foot line still counts every step Ready hid')
})

test('Ready on: a quest with nothing doable has no header at all and no Next; the foot still counts it', () => {
  const v = questOverlayTreeView([t('q:Q', 0, 'quest'), t('x', 1)], [row({ key: 'x', lacks: LACK })], { ready: true, focus: false })
  assert.deepEqual(v.lines, [])
  assert.equal(v.next, undefined)
  assert.equal(v.hidden, 1)
})

test('siblings feeding one step: the first is the Next, the rest numbered, no "then" line when the step is drawn', () => {
  const tree = [t('q:Q', 0, 'quest'), t('Hand', 1), t('x', 2), t('y', 2), t('z', 2)]
  const rows = ['x', 'y', 'z', 'Hand'].map((key) => row({ key, state: 'ready' }))
  const v = questOverlayTreeView(tree, rows, { ready: true, focus: false })
  assert.equal(v.next?.row.key, 'x')
  assert.deepEqual(kinds(v.lines), ['quest:q:Q', 'step:y', 'step:z', 'step:Hand'])
})

test('Focus: the current step and the next two in doing order, no ancestor rows', () => {
  const tree = [t('q:Q', 0, 'quest'), t('Final', 1), t('A', 2), t('a1', 3), t('a2', 3), t('B', 2), t('b1', 3), t('C', 2), t('c1', 3)]
  const rows = ['c1', 'b1', 'a1', 'a2', 'A', 'B', 'C', 'Final'].map((key) => row({ key, state: 'ready' }))
  const v = questOverlayTreeView(tree, rows, { ready: true, focus: true })
  assert.equal(v.next?.row.key, 'a1', 'the current step is the Next')
  assert.deepEqual(kinds(v.lines), ['quest:q:Q', 'step:a2', 'step:A', 'then:Final'])
  assert.equal(v.later, 5)
})

test('This zone: only steps here, no ancestor rows; no-zone steps are counted, not dropped silently', () => {
  const v = questOverlayTreeView(TREE, ROWS, { ready: false, focus: false, here: 'Here' })
  assert.equal(v.next?.row.key, 'a1')
  assert.deepEqual(kinds(v.lines), ['quest:q:Q', 'step:a2', 'step:A', 'then:Final'])
  assert.equal(v.noZone, 1, 'B has no fixed zone')
  assert.equal(questNoZoneText(v.noZone), '1 step with no fixed zone')
  // then Ready, then Focus: the quest keeps its header (its "2 not ready" button) under the Next
  const both = questOverlayTreeView(TREE, ROWS, { ready: true, focus: false, here: 'Here' })
  assert.equal(both.next?.row.key, 'a1')
  assert.deepEqual(kinds(both.lines), ['quest:q:Q!2'])
})

test('This zone follows the player live: a new zone gives a new list; nothing here names the nearest zone', () => {
  const far = ROWS.map((r) => (r.zone === 'Far' ? { ...r, hops: 0 } : r.zone === 'Here' ? { ...r, hops: 2 } : r))
  const v = questOverlayTreeView(TREE, far, { ready: false, focus: false, here: 'Far' })
  assert.equal(v.next?.row.key, 'b1', 'the Next follows This zone')
  assert.equal(v.next?.then, 'B', 'B is not here, so the Next names it')
  assert.deepEqual(kinds(v.lines), ['quest:q:Q', 'step:Final'])
  const away = ROWS.map(({ hops: _h, ...r }) => ({ ...r, ...(r.zone === undefined ? {} : { hops: 3 }) }))
  assert.equal(questOverlayTreeView(TREE, away, { ready: false, focus: false, here: 'Nowhere' }).shown, 0)
  const nearest = ROWS.map((r) => ({ ...r, hops: r.zone === 'Far' ? 1 : r.zone === 'Here' ? 3 : undefined }))
  assert.equal(questHereEmptyText('Nowhere', nearest), 'Nothing to do in Nowhere for your plan. Nearest: Far.')
  assert.equal(questHereTail(ROWS, 'Here'), '3 here of 6')
  assert.ok(questRowHere({ zone: 'Castle Mistmoore', hops: 0 }, 'Mistmoore'), 'the publisher\'s hop count (zone table names) decides')
  assert.ok(questRowHere({ zone: 'west freeport' }, 'West Freeport'))
})

test('the flat lists (Closest zone, the header count) honour This zone too', () => {
  const v = questOverlayView(ROWS, { sort: 'zone', ready: false, here: 'Here', onlyHere: true })
  assert.deepEqual(v.groups.map((g) => g.label), ['Here · here'])
  assert.equal(v.noZone, 1)
  assert.equal(v.open, 6, 'the count of open steps is the whole plan\'s')
})

test('a folded quest shows its header only', () => {
  const v = questOverlayTreeView(TREE, ROWS, { ready: false, focus: false, collapsed: new Set(['Q']) })
  assert.deepEqual(kinds(v.lines), ['quest:q:Q'])
  assert.equal(v.lines[0]?.collapsed, true)
})

test('the payload: the tree rides along versioned; an older payload (no tree) and junk rows read safely', () => {
  const { tree, rows } = build({ plan: [ZIMEL] })
  const back = parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows, tree })))
  assert.equal(back.v, 2)
  assert.deepEqual(back.tree, tree)
  const old = parseQuestOverlay(JSON.stringify({ loaded: true, plan: 1, rows }))
  assert.equal(old.tree, undefined, 'an older payload draws the flat list')
  assert.equal(old.rows.length, rows.length)
  const odd = parseQuestOverlay(JSON.stringify({ v: 3, loaded: true, plan: 1, rows, tree: [{ key: 'x', kind: 'galaxy', level: 1, quest: 'Q' }, { key: 'y', kind: 'step', level: -1, quest: 'Q' }, ...tree] }))
  assert.deepEqual(odd.tree, tree, 'a row of a kind this build does not know is skipped')
  assert.ok(rows.some((r) => r.for !== undefined), 'a step says what it is for (the Closest zone sort\'s second line)')
})

test('"N not ready" opened on one quest shows its held-back steps in place, dimmed; the others stay Ready-only', () => {
  const two = [...TREE, t('q:R', 0, 'quest', 'R'), t('Rfinal', 1, 'step', 'R'), t('r1', 2, 'step', 'R'), t('r2', 2, 'step', 'R')]
  const rows = [...ROWS, row({ key: 'r1', state: 'ready' }), row({ key: 'r2', lacks: LACK }), row({ key: 'Rfinal', lacks: LACK })]
  const shut = questOverlayTreeView(two, rows, { ready: true, focus: false })
  assert.equal(shut.next?.row.key, 'a1', 'one Next for the whole plan')
  assert.deepEqual(kinds(shut.lines), ['quest:q:Q!4', 'step:b1', 'then:B', 'quest:q:R!2', 'step:r1', 'then:Rfinal'])
  const open = questOverlayTreeView(two, rows, { ready: true, focus: false, revealed: new Set(['Q']) })
  assert.deepEqual(kinds(open.lines), ['quest:q:Q!4', 'step:a2', 'step:A', 'step:b1', 'step:B', 'step:Final', 'quest:q:R!2', 'step:r1', 'then:Rfinal'])
  assert.equal(open.lines[0]?.revealed, true)
  assert.equal(open.lines.find((l) => l.tree.key === 'q:R')?.revealed, undefined, 'the other quest is untouched')
  assert.ok(open.lines.find((l) => l.tree.key === 'a2')?.row?.lacks.length === 1, 'drawn with what it lacks (dimmed)')
  assert.equal(open.hidden, shut.hidden, 'the foot still counts every held-back step')
  const focused = questOverlayTreeView(two, rows, { ready: true, focus: true, revealed: new Set(['Q']) })
  assert.equal(kinds(focused.lines).filter((k) => k.startsWith('step')).length + (focused.next === undefined ? 0 : 1), 3, 'Focus is unchanged by it (the Next is its current step)')
})

test('remembered opened quests: kept on the quest overlay only, pruned when a quest leaves the plan', () => {
  const cfg = { open: true, locked: false, bgAlpha: 0.8, questOverlay: { revealed: ['Q', 7, ''], collapsed: ['R'] } } as unknown as OverlayConfig
  applyQuestOverlayKnobs('quests', cfg)
  assert.deepEqual(cfg.questOverlay, { revealed: ['Q'], collapsed: ['R'] })
  assert.deepEqual(readQuestOverlayKnobs({ revealed: ['Q'] }).revealed, ['Q'])
  const list = ['Q', 'Gone']
  assert.deepEqual(prunedPages(list, new Set(['Q', 'R'])), ['Q'])
  const same = ['Q']
  assert.equal(prunedPages(same, new Set(['Q'])), same, 'nothing left the plan: the same list, no write')
  assert.deepEqual([...questTreePages(TREE)], ['Q'])
})
