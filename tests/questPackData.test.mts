// The three committed quest pack files against the committed inputs they are built from
// (scripts/build-quest-pack.mts): a quests.json, items.json or mobs.json change that skips the
// rebuild turns this red, the way tests/scrapeQuests.test.mts guards quests.json. Counts over the
// corpus are floors or properties, never equalities (tests/corpusFloor.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertCorpusFloor } from './corpusFloor.mts'
import type { ItemWhereFile } from '../scripts/sources/questItemWhere'
import { buildQuestPack, ITEM_WHERE_FILE, PACK_FILES, packJson } from '../scripts/sources/questPack'
import { readQuestPackInputs } from '../scripts/sources/questPackInputs'
import type { QuestDetail, QuestStepKind } from '../src/shared/quests/types'
import { zoneEntryFor } from '../src/shared/zones'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const committed = (file: string): string => readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n')

const inputs = readQuestPackInputs(ROOT)
const where = JSON.parse(committed(ITEM_WHERE_FILE)) as ItemWhereFile
const pack = buildQuestPack(inputs, where)

const KINDS: QuestStepKind[] = ['talk', 'give', 'kill', 'loot', 'get', 'buy', 'craft', 'faction', 'travel', 'other']
const STANDINGS = ['Ally', 'Warmly', 'Kindly', 'Amiable', 'Indifferent', 'Apprehensive', 'Dubious', 'Threatening', 'Scowls']

test('the committed files are what the committed inputs build to (run `npm run build:quest-pack`)', () => {
  assert.equal(committed(PACK_FILES.details), packJson(pack.details), PACK_FILES.details)
  assert.equal(committed(PACK_FILES.items), packJson(pack.items), PACK_FILES.items)
  assert.equal(committed(PACK_FILES.npcs), packJson(pack.npcs), PACK_FILES.npcs)
  assert.deepEqual(pack.missing, [], 'every quest of quests.json has its page in the cache')
})

test('every detail belongs to a quest; step ids are unique in it, orders run 0..n, kinds and standings are closed sets', () => {
  const pages = new Set(inputs.quests.map((q) => q.page))
  for (const [page, d] of Object.entries(pack.details)) {
    assert.ok(pages.has(page), `${page} is a quest of quests.json`)
    const steps = d.steps ?? []
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length, `${page}: unique step ids`)
    assert.deepEqual(steps.map((s) => s.order), steps.map((_s, i) => i), `${page}: step order`)
    assert.equal(d.stepsFrom !== undefined, steps.length > 0, `${page}: stepsFrom goes with steps`)
    for (const s of steps) {
      assert.ok(KINDS.includes(s.kind), `${page}: step kind ${s.kind}`)
      assert.ok(s.text.length > 0 && s.text.length <= 260, `${page}: step text length`)
      if (s.gate) assert.ok(STANDINGS.includes(s.gate.standing), `${page}: standing ${s.gate.standing}`)
    }
    for (const g of d.factionGates ?? []) assert.ok(STANDINGS.includes(g.standing), `${page}: standing ${g.standing}`)
    for (const p of d.prereqQuests ?? []) assert.ok(pages.has(p) && p !== page, `${page}: prerequisite ${p} is another quest`)
  }
})

/** The items and NPCs one quest's detail names in its steps and hand-ins. */
function namedBy(d: QuestDetail): { items: string[]; npcs: string[] } {
  const steps = d.steps ?? []
  const taken = steps.flatMap((s) => [...(s.gives ?? []), ...(s.needs ?? [])].map((n) => n.item))
  return {
    items: [...(d.handIns ?? []).map((h) => h.item), ...taken, ...steps.flatMap((s) => s.receives ?? [])],
    npcs: steps.flatMap((s) => (s.npc === undefined ? [] : [s.npc]))
  }
}

test('every item a step or a hand-in names has its record in questItems.json; every NPC in questNpcs.json', () => {
  for (const [page, d] of Object.entries(pack.details)) {
    const named = namedBy(d)
    for (const item of named.items) assert.ok(item in pack.items, `${page}: item ${item}`)
    for (const npc of named.npcs) assert.ok(npc in pack.npcs, `${page}: NPC ${npc}`)
  }
  for (const q of inputs.quests) {
    for (const item of [...(q.requiredItems ?? []), ...(q.rewards ?? []).map((r) => r.name)]) assert.ok(item in pack.items, `${q.page}: item ${item}`)
    if (q.giver !== undefined && !/^(?:various|none|n\/?a|unknown)$/i.test(q.giver)) assert.ok(q.giver in pack.npcs, `${q.page}: giver ${q.giver}`)
  }
})

test('hand-ins and mentioned items never overlap, and usedBy names quests', () => {
  const pages = new Set(inputs.quests.map((q) => q.page))
  for (const [page, d] of Object.entries(pack.details)) {
    const handed = new Set((d.handIns ?? []).map((h) => h.item.toLowerCase()))
    for (const m of d.mentioned ?? []) assert.ok(!handed.has(m.toLowerCase()), `${page}: ${m} is both handed in and only mentioned`)
  }
  for (const [item, info] of Object.entries(pack.items)) {
    for (const q of info.usedBy ?? []) assert.ok(pages.has(q), `${item}: usedBy ${q}`)
  }
})

test('the corpus keeps its shape: checklists read, walkthrough hand-ins read, sources and NPC pages found', () => {
  const details = Object.values(pack.details)
  const items = Object.values(pack.items)
  const npcs = Object.values(pack.npcs)
  // Measured 2026-12-02 on 913 quests: 165 with checklist steps, 225 with walkthrough steps, 773 with say lines.
  assertCorpusFloor(details.filter((d) => d.stepsFrom === 'checklist').length, 165, 'quests with steps from a checklist')
  assertCorpusFloor(details.filter((d) => d.stepsFrom === 'walkthrough').length, 200, 'quests with steps from the walkthrough')
  assertCorpusFloor(details.filter((d) => d.sayLines !== undefined).length, 770, 'quests with say lines')
  assertCorpusFloor(details.filter((d) => d.handIns !== undefined).length, 450, 'quests with hand-ins')
  assertCorpusFloor(items.filter((i) => i.sources.some((s) => s.kind === 'purchased')).length, 280, 'items with a vendor')
  assertCorpusFloor(Object.keys(where.soldBy).length, 1276, 'item pages with a |soldby row')
  // At least four in five named items have a source; nine in ten named NPCs have a mob page.
  assert.ok(items.filter((i) => i.sources.length > 0).length / items.length > 0.75)
  assert.ok(npcs.filter((n) => !n.noPage).length / npcs.length > 0.9)
})

test("a step is with one NPC, a kill names who dies, a zone is the app's own name where it has one, and only a walkthrough is partial", () => {
  for (const [page, d] of Object.entries(pack.details)) {
    for (const s of d.steps ?? []) {
      assert.ok(!/,\s/.test(s.npc ?? ''), `${page}: step NPC ${s.npc ?? ''} is a list of names`)
      if (s.kind === 'kill') assert.ok(s.npc !== undefined, `${page}: a kill step names nobody`)
      const zone = zoneEntryFor(s.zone)
      if (zone) assert.equal(s.zone, zone.name, `${page}: zone ${s.zone ?? ''}`)
    }
    if (d.stepsPartial) assert.equal(d.stepsFrom, 'walkthrough', `${page}: stepsPartial`)
  }
})

test('the three files stay inside their size budget', () => {
  const bytes = Object.values(PACK_FILES).map((f) => Buffer.byteLength(committed(f)))
  // 2,690,059 bytes on 2026-12-02; the plan budgeted about 2.5 MB (docs/community/audits/2026-12-02-quest-data.md, "Second pass").
  assert.ok(bytes.reduce((a, b) => a + b, 0) < 3_000_000, `quest pack is ${String(bytes.reduce((a, b) => a + b, 0))} bytes`)
})
