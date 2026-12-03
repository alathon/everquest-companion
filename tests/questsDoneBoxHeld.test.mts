// The Done box on graph nodes and list rows (plan D22) follows the panel's tick law, and a held count
// names its witness and the inventory export's date (plan D25) without inventing a second number.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questDoneBox, questDoneSwitch } from '../src/shared/quests/questNodeLog'
import { nodeTickKeys, nodeTickOf } from '../src/shared/quests/questProgressStore'
import { questExportLine, questHeldCaption, questHeldSource, questHeldTag, questNodeHave } from '../src/shared/quests/questHeld'
import { inventoryExportFrom } from '../src/shared/quests/questEvidence'
import { EMPTY_QUEST_EVIDENCE, type QuestEvidence } from '../src/shared/quests/types'
import { input, torrid, zimel, ZIMEL, TORRID } from './questsGraphFixtures.mts'

const day = (ms: number): string => `D${String(ms)}`
const OPEN = { full: false, loading: false }

test('the Done box writes the same keys and values as the panel switch, for every node of a plan graph', () => {
  const ticks = { [`${ZIMEL}|i:cloth shirt`]: true, [`${TORRID}|i:burning soul of the pious`]: false }
  const g = buildQuestGraph(input([zimel, torrid], { progress: { ticks, plan: [], pins: [] }, evidence: { ...EMPTY_QUEST_EVIDENCE, held: { 'glowing sword hilt': 1 } } }))
  let boxes = 0
  for (const n of g.nodes) {
    const box = questDoneBox(n, ticks, OPEN)
    if (nodeTickKeys(n).length === 0) {
      assert.equal(box, null, `${n.key}: no quest's own steps carry it, so no box`)
      continue
    }
    boxes++
    const sw = questDoneSwitch(n, nodeTickOf(n, ticks))
    assert.ok(box !== null)
    assert.deepEqual([box.checked, box.next, box.keys], [sw.checked, sw.next, nodeTickKeys(n)], n.key)
    assert.equal(box.disabled, false)
    assert.ok(box.label.startsWith('Done: ') && box.label.length > 6, box.label)
  }
  assert.ok(boxes > 10, `most nodes carry a box (${String(boxes)})`)
})

test('a log-proved node shows checked; unticking it is a tick of false (taken back), a hand tick clears to null', () => {
  const g = buildQuestGraph(input([zimel], { evidence: { ...EMPTY_QUEST_EVIDENCE, held: { 'glowing sword hilt': 1 } } }))
  const hilt = g.byKey.get('i:glowing sword hilt')
  assert.ok(hilt)
  const fromLog = questDoneBox(hilt, {}, OPEN)
  assert.deepEqual([fromLog?.checked, fromLog?.next], [true, false])
  const hand = questDoneBox(hilt, { [`${ZIMEL}|i:glowing sword hilt`]: true }, OPEN)
  assert.deepEqual([hand?.checked, hand?.next], [true, null])
})

test('the box waits while progress loads, and refuses a new tick (not an untick) when the store is full', () => {
  const g = buildQuestGraph(input([zimel]))
  const shirt = g.byKey.get('i:cloth shirt')
  assert.ok(shirt)
  assert.equal(questDoneBox(shirt, {}, { full: false, loading: true })?.disabled, true)
  assert.equal(questDoneBox(shirt, {}, { full: true, loading: false })?.disabled, true)
  const ticks = { [`${ZIMEL}|i:cloth shirt`]: true }
  const ticked = buildQuestGraph(input([zimel], { progress: { ticks, plan: [], pins: [] } })).byKey.get('i:cloth shirt')
  assert.ok(ticked)
  assert.equal(questDoneBox(ticked, ticks, { full: true, loading: false })?.disabled, false)
})

const ev = (o: Partial<QuestEvidence>): QuestEvidence => ({ ...EMPTY_QUEST_EVIDENCE, ...o })
const exp = { at: 100, bank: true, counted: true, counts: { shell: 3, gem: 1 } }

test('the held count says which witness it is: the export (with its date, less later hand-ins) or the log', () => {
  const e = ev({ held: { shell: 2, gem: 4, bone: 1 }, heldFrom: { shell: 'inventory', gem: 'loot', bone: 'loot' }, inventory: exp })
  const shell = questHeldSource('shell', 2, e)
  assert.deepEqual([shell.witness, shell.lessSince, shell.exportCount], ['export', 1, 3])
  assert.equal(questHeldCaption(shell, day), 'inventory export, D100, less 1 handed in since')
  assert.equal(questHeldTag(shell, day), 'export, D100')
  assert.equal(questHeldCaption(questHeldSource('gem', 4, e), day), 'from your log; the export of D100 counted 1')
  assert.equal(questHeldCaption(questHeldSource('bone', 1, e), day), 'from your log; not in the export of D100')
  assert.equal(questHeldCaption(questHeldSource('rock', 0, e), day), 'none in the export of D100')
  assert.equal(questHeldTag(questHeldSource('rock', 0, e), day), '')
})

test('no export: no number is invented and nothing is said per row; the page says it once', () => {
  const e = ev({ held: { shell: 2 }, heldFrom: { shell: 'loot' } })
  assert.equal(questHeldCaption(questHeldSource('shell', 2, e), day), 'from your log')
  assert.equal(questHeldCaption(questHeldSource('gem', 0, e), day), '')
  assert.equal(questHeldSource('gem', 0, e).exportCount, undefined)
  assert.match(questExportLine(undefined, day), /^No inventory export yet/)
  assert.match(questExportLine(exp, day), /D100 \(bags and bank\)/)
  assert.match(questExportLine({ ...exp, bank: false }, day), /the bank was closed/)
  assert.match(questExportLine({ ...exp, counted: false }, day), /not counted/)
})

test('the export record: its own counts, its date from the game (else the file), the bank only when covered', () => {
  const rows = [{ key: 'shell', inv: 3 }, { key: 'gem', inv: 0 }]
  assert.equal(inventoryExportFrom(rows, undefined, true), undefined)
  const x = inventoryExportFrom(rows, { generatedAt: 5, loadedAt: '2026-12-01T10:00:00Z', storagesCovered: ['general', 'bank'] }, true)
  assert.deepEqual(x, { counted: true, counts: { shell: 3 }, at: 5, bank: true })
  const y = inventoryExportFrom(rows, { loadedAt: '2026-12-01T10:00:00Z' }, false)
  assert.deepEqual(y, { counted: false, counts: { shell: 3 }, at: Date.parse('2026-12-01T10:00:00Z') })
})

test('a node shows "have / need" only where a count is needed or some is held, never on a done step', () => {
  assert.equal(questNodeHave({ have: 2, need: 4, item: 'Shell', kind: 'item', state: 'todo' }), '2 / 4')
  assert.equal(questNodeHave({ have: 1, need: 1, item: 'Shell', kind: 'item', state: 'held' }), '1 / 1')
  assert.equal(questNodeHave({ have: 0, need: 1, item: 'Shell', kind: 'item', state: 'todo' }), '')
  assert.equal(questNodeHave({ have: 0, need: 4, item: 'Shell', kind: 'hand', state: 'done' }), '')
  assert.equal(questNodeHave({ have: 3, need: 1, kind: 'gate', state: 'todo' }), '')
})
