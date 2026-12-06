// A read step ticks itself from the log (owner, 2026-12-05, asked whether the app should read the item's text
// a right-click prints and tick required "right-click to read" steps for every player: "sure tick it").
//
// The chain: the quest pack builder writes each read item's text (scripts/sources/questReads.ts, from the item
// page or the quest page's quote) to questReads.json; the engine files a row each time a log line is that whole
// text (quest_reads.rs, its own tests); the Quests tab reads the rows as `QuestEvidence.reads` and
// `readVerdict` (questState.ts) marks the read step done, under the same laws as a hand-in: after the quest's
// last Start over, and never over the player's own untick. On the shipped data, in the owner's state on
// The Torrid Corruptor (Dark Reaver and the three things held, 8 of 17).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { bookText, buildQuestReads, pageQuotes, QUEST_READS_FILE, questReadsJson, readItems, readKey, readText } from '../scripts/sources/questReads'
import { questWikitext } from '../scripts/sources/questPackInputs'
import type { QuestPageMember } from '../scripts/sources/questPackInputs'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { graphEvidenceRead, sameGraphEvidence } from '../src/shared/quests/questGraphReuse'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOverlayTree, questOverlayTreeView } from '../src/shared/quests/questOverlayTree'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questNodeReads } from '../src/shared/quests/questStepRole'
import type { QuestEvidence } from '../src/shared/quests/types'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import type { QuestReadRow } from '../src/shared/questReads'
import type { QuestEntry } from '../src/shared/types'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const REAL: QuestPackFiles = {
  details: questDetailsJson as unknown as QuestPackFiles['details'],
  items: questItemsJson as unknown as QuestPackFiles['items'],
  npcs: questNpcsJson as unknown as QuestPackFiles['npcs'],
  quests: questsJson.quests
}
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
const T = 'The Torrid Corruptor'
const PIOUS = 'Burning Soul of the Pious'
const VIRTUOUS = 'Burning Soul of the Virtuous'
const PIOUS_READ = 'Right-click the Burning Soul of the Pious to get the text.'
const GRIMROT = 'Give Dark Reaver + Burning Soul of the Pious to Lord Grimrot'
const HELD = { 'dark reaver': 1, 'burning soul of the pious': 1, 'burning soul of the virtuous': 1, soulfire: 1 }
const MEMBERS = JSON.parse(readFileSync(join(ROOT, 'scripts/sources/cache/quests/quest-pages.json'), 'utf8')) as QuestPageMember[]
const READS = (JSON.parse(readFileSync(join(ROOT, QUEST_READS_FILE), 'utf8')) as { reads: Record<string, string> }).reads
const wiki = (title: string): string => {
  const id = MEMBERS.find((m) => m.title === title)?.pageid
  const text = id === undefined ? null : questWikitext(ROOT, id)
  assert.ok(text !== null, `the quest cache holds ${title}`)
  return text
}

/** 2026-12-05 15:20:38 Alaska time, the owner's last read before the hand-in. */
const READ_AT = Date.UTC(2026, 11, 6, 0, 20, 38)

function torrid(o: { reads?: QuestReadRow[]; ticks?: Record<string, boolean>; since?: Record<string, number> } = {}): QuestGraph {
  const evidence: QuestEvidence = { ...EMPTY_QUEST_EVIDENCE, held: HELD, ...(o.reads === undefined ? {} : { reads: o.reads }) }
  const progress = { ...EMPTY_QUEST_PROGRESS, plan: [T], ticks: o.ticks ?? {}, since: o.since ?? {} }
  return buildQuestGraph({ quests: [must(CAT, T)], catalog: (p) => CAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([T]), progress, evidence, options: { countKey: questCountKey } })
}

const readNode = (g: QuestGraph): QuestGraphNode => {
  const n = g.nodes.find((x) => x.verb === PIOUS_READ)
  assert.ok(n, 'the required read is a step')
  return n
}

function nextVerb(g: QuestGraph, ticks: Record<string, boolean> = {}): string | undefined {
  const rows = questOverlayRows({ graph: g, standings: {}, ticks, full: false, loading: false, npcs: FULL.npcs, recent: [] })
  const tree = questOverlayTree({ graph: g, quests: [{ page: T, name: T }], rows })
  return questOverlayTreeView(tree, rows, { ready: false, focus: false }).next?.row.verb
}

test('the builder: an item page\'s bookcontents and a quest page\'s quote, one paragraph each, the label line dropped', () => {
  const own = bookText(wiki(PIOUS))
  assert.ok(own?.startsWith('As you stare into the fading embers within your palm, you are haunted by the visage of Brother Hayle'), own)
  assert.ok(!own.includes('After right-clicking'), 'the label line is no part of the text')
  assert.equal(readText(':After clicked on:\nAs you stare.'), 'As you stare.')
  assert.equal(readText("''Page 1''\n\nPage 2"), undefined, 'two paragraphs cannot be one log line')
  assert.equal(readText('[[Lord Grimrot|Grimrot]] curses you.'), 'Grimrot curses you.', 'links read as their words')
  const torridPage = wiki(T)
  assert.deepEqual(pageQuotes(torridPage, PIOUS).map(readKey), [readKey(own)], 'the page quotes the same words; "the clicked version" line is no click')
  assert.equal(pageQuotes(torridPage, 'Burning Soul of the Pestilent').length, 1, '"Right-click the [[...]]:" then its quote')
})

test('the committed texts: every item a step reads has one, its page and the quest page agree, and the log prints it word for word', () => {
  const built = buildQuestReads({ root: ROOT, members: MEMBERS, details: FULL.details })
  assert.deepEqual(built.noText, [], 'every read item has a text')
  assert.deepEqual(built.notes, [], 'no quote disagrees with its item page; no two items share a text')
  assert.equal(readFileSync(join(ROOT, QUEST_READS_FILE), 'utf8').replace(/\r\n/g, '\n'), questReadsJson(built.reads), 'run `npm run build:quest-pack`')
  assert.deepEqual([...readItems(FULL.details).values()].map((r) => r.item).sort(), [PIOUS, VIRTUOUS], 'the shipped data reads two items')
  // the scrubbed fixture (tests/fixtures/quest-reads.log, the owner's lines): each read is a committed text whole
  const keys = new Map(Object.entries(READS).map(([item, text]) => [readKey(text), item]))
  const seen = readFileSync(join(ROOT, 'tests/fixtures/quest-reads.log'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('fading embers'))
    .map((l) => keys.get(readKey(l.replace(/^\[[^\]]+\] /, ''))))
  assert.deepEqual(seen, [PIOUS, PIOUS, VIRTUOUS, PIOUS, PIOUS])
})

test("a read of the step's item ticks the read step, and the overlay's Next moves on to the hand-in to Lord Grimrot", () => {
  assert.equal(questNodeReads(readNode(torrid())), PIOUS)
  assert.equal(readNode(torrid()).state, 'todo')
  assert.equal(nextVerb(torrid()), PIOUS_READ, 'before the read, the read is the Next')
  const g = torrid({ reads: [{ ts: READ_AT - 60_000, item: PIOUS }, { ts: READ_AT, item: PIOUS }] })
  const n = readNode(g)
  assert.equal(n.state, 'done')
  assert.equal(n.why, 'read')
  assert.deepEqual(n.evidence, { ts: READ_AT, item: PIOUS }, 'the newest read is the evidence')
  assert.equal(nextVerb(g), GRIMROT)
})

test("a read before the quest's Start over, or of another item, does not tick it", () => {
  assert.equal(readNode(torrid({ reads: [{ ts: READ_AT, item: VIRTUOUS }] })).state, 'todo', 'the Virtuous is not the Pious')
  assert.equal(readNode(torrid({ reads: [{ ts: READ_AT, item: PIOUS }], since: { [T]: READ_AT + 1 } })).state, 'todo', 'read before Start over')
  assert.equal(readNode(torrid({ reads: [{ ts: READ_AT, item: 'burning soul of the pious' }] })).state, 'done', 'the item matched by its count key')
})

test("the player's own untick stands over the log: the read step stays not done, and says why", () => {
  const key = readNode(torrid()).key
  const ticks = { [`${T}|${key}`]: false }
  const n = readNode(torrid({ reads: [{ ts: READ_AT, item: PIOUS }], ticks }))
  assert.equal(n.state, 'todo')
  assert.equal(questNodeLog(n, false).text, 'You marked this not done, so the log mark is set aside')
})

test('the panel says where the tick came from, and before it, what will tick it', () => {
  const done = readNode(torrid({ reads: [{ ts: READ_AT, item: PIOUS }] }))
  assert.deepEqual(questNodeLog(done, undefined), { tone: 'ok', text: "Read: Burning Soul of the Pious's text seen in your log", ts: READ_AT })
  assert.deepEqual(questNodeLog(readNode(torrid()), undefined), { tone: 'dim', text: "Ticks itself when your log shows the item's text: right-click it in game" })
  const plain = { ...readNode(torrid()), text: 'Invis and run up to the Windmill on Island 4' }
  assert.equal(questNodeReads(plain), undefined, 'a plain step that reads nothing')
  assert.equal(questNodeLog(plain, undefined).text, 'Not tracked from the log: tick it yourself')
})

test('a new read is new evidence: the built graph is not reused for it', () => {
  const ev: QuestEvidence = { ...EMPTY_QUEST_EVIDENCE, held: HELD }
  const g = torrid()
  const read = graphEvidenceRead(g, ev, questCountKey)
  assert.ok(sameGraphEvidence(read, ev))
  assert.ok(!sameGraphEvidence(read, { ...ev, reads: [{ ts: READ_AT, item: PIOUS }] }))
})
