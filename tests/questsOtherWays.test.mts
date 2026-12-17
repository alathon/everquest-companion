// ONE WAY TO AN ITEM (owner 2026-12-16, the Monk Epic Quest: "we need to have optional questlines to get an item be not
// shown unless someone wants to do optional questlines"; "we just wasted time questing for the robe of the lost circle,
// only to find out, it's optional and we could have just killed some dude for it"; "unless it has a huge faction hit").
// questOtherWays.ts picks, questOptionalSteps.ts leaves out what the page calls optional, questGraphTrim.ts cuts. The
// shipped quest pack throughout.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questStepCount, questOldSteps } from '../src/shared/quests/questGraphView'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { layoutQuestGraph, WAY_LINE } from '../src/shared/quests/questLayout'
import { itemNeedOf } from '../src/shared/quests/questEpicKeep'
import { questItemWarning, questPlanItemKeys, questPlanItemNeeds, questPlanSellNeeds } from '../src/shared/quests/questLootWarn'
import { questNextSteps } from '../src/shared/quests/questNext'
import { questPageOptional } from '../src/shared/quests/questOptionalSteps'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOptionalWords, questStepOrWay, questTakeWay, questWayLines } from '../src/shared/quests/questOtherWays'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import { questItemsNeeded, questStillToGet } from '../src/shared/quests/questPlan'
import { decodeTickKey, encodeTickKey } from '../src/shared/quests/questProgressKeys'
import { setTicks } from '../src/shared/quests/questProgressStore'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestEvidence } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const PACK = hydrateQuestPack({ details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests })
const CAT = new Map<string, QuestEntry>(questsJson.quests.map((q) => [q.page, q as QuestEntry]))
const MONK = 'Monk Epic Quest'
const ROBE = 'i:robe of the lost circle'
const BAND = 'q:Monk Headband Quests'
const CHAIN = ['Monk Headband Quests', 'Monk Sash Quests', 'Monks of The Whistling Fist', 'The Lost Circle']

interface Ask {
  ticks?: Record<string, boolean>
  held?: Record<string, number>
  plan?: string[]
  optional?: boolean
  ignored?: ReadonlySet<string>
}
/** A quest page, or with `plan` the plan's one graph. */
const graph = (pages: readonly string[], x: Ask = {}): QuestGraph =>
  buildQuestGraph({
    quests: pages.map((p) => must(CAT, p)),
    catalog: (p) => CAT.get(p),
    details: PACK.details,
    items: PACK.items,
    npcs: PACK.npcs,
    inPlan: new Set(pages.length > 1 ? pages : []),
    progress: { ...EMPTY_QUEST_PROGRESS, ticks: x.ticks ?? {}, plan: x.plan ?? (pages.length > 1 ? [...pages] : []) },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held: x.held ?? {} },
    ignored: x.ignored,
    options: { countKey: questCountKey, optionalSteps: x.optional === true }
  })

const kill = (g: QuestGraph): QuestGraphNode => {
  const n = g.nodes.find((x) => x.shortcut === true)
  assert.ok(n, 'the kill is drawn')
  return n
}
const waysOn = (g: QuestGraph, item: string): QuestGraphNode => {
  const n = g.nodes.find((x) => x.ways?.item === item)
  assert.ok(n, `no step with another way to ${item}`)
  return n
}
/** The ticks after the press on the box's first other way. */
const pressed = (g: QuestGraph, at: QuestGraphNode, ticks: Record<string, boolean> = {}): Record<string, boolean> => {
  let s = { ...EMPTY_QUEST_PROGRESS, ticks }
  questTakeWay(must(g.byKey, at.key).ways?.others[0] ?? assert.fail('no other way'), (keys, value) => { s = setTicks(s, keys, value) })
  return s.ticks
}

test('the Monk Epic: the kill stands alone for the robe, and no step, count or table asks for the long way', () => {
  const g = graph([MONK])
  const k = kill(g)
  assert.deepEqual([k.lines, k.need, k.optional], [['Kill Brother Zephyl · 1 more', 'Robe of the Lost Circle', 'The Rathe Mountains · L61'], 1, undefined])
  for (const gone of [ROBE, BAND, 'q:Monk Sash Quests', 'i:needle of the void', 'i:the idol', 'i:silk swatch']) assert.equal(g.byKey.has(gone), false, gone)
  assert.deepEqual(questWayLines(k).map((l) => l.text), ['Replaces 12 quest steps', 'Faction hit unknown, /con first', 'or do the quest, 0 of 12 steps done'])
  assert.equal(questWayLines(k, true).at(-1)?.text, 'or do the quest, 0 of 12 done')
  assert.equal(questStepCount(g).total, g.nodes.length)
  const rows = [...questItemsNeeded(g, [], PACK.items), ...questStillToGet(g, [], PACK.items)].map((r) => r.item)
  assert.ok(rows.includes('Robe of the Lost Circle') && !rows.some((i) => ['Purple Headband', 'The Idol', 'Silk Swatch', 'Needle of the Void'].includes(i)), rows.join(', '))
  const tile = questNextSteps(g, { items: PACK.items, npcs: PACK.npcs }, 3).find((t) => t.key === k.key)
  assert.deepEqual([tile?.text, tile?.way, tile?.whom], ['Robe of the Lost Circle: kill Brother Zephyl or Brother Qwinn', 'Replaces 12 quest steps · level 61 · faction hit unknown, /con first', ['Brother Zephyl', 'Brother Qwinn']])
  const row = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: PACK.npcs, recent: [], items: PACK.items }).find((r) => r.key === k.key)
  assert.deepEqual([row?.verb, row?.warns], ['Kill Brother Zephyl or Brother Qwinn for Robe of the Lost Circle', ['Replaces 12 quest steps · Faction hit unknown, /con first']])
})

test('a press shows the quest instead, the same press on its box goes back, and a pick is kept by page id', () => {
  const g = graph([MONK])
  const ticks = pressed(g, kill(g))
  const quest = graph([MONK], { ticks })
  const robe = must(quest.byKey, ROBE)
  assert.ok(quest.byKey.has(BAND) && quest.byKey.has('i:the idol') && !quest.nodes.some((n) => n.shortcut === true))
  assert.deepEqual(questWayLines(robe).map((l) => l.text), ['or kill Brother Zephyl or Brother Qwinn', 'faction hit unknown, /con first'])
  assert.deepEqual([questStepOrWay(quest, kill(g).key)?.key, questStepOrWay(g, ROBE)?.key], [ROBE, kill(g).key], 'the open panel follows the swap')
  const back = graph([MONK], { ticks: pressed(quest, robe, ticks) })
  assert.ok(kill(back))
  assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, quest, [MONK]), [], 'a pick is no old step')
  const ids = new Map([[MONK, 15741]])
  for (const key of [...Object.keys(ticks), `${MONK}|w:${kill(g).key}`]) {
    const stored = encodeTickKey(key, ids)
    assert.ok(!stored.includes(MONK), stored)
    assert.equal(decodeTickKey(stored, new Map([[15741, MONK]])), key)
  }
})

test('progress on the quest is said on the kill, never switched to; a robe made is a robe had; ticks off the graph are kept', () => {
  const ticks = { [`${MONK}|i:needle of the void`]: true }
  const g = graph([MONK], { ticks, held: { 'the idol': 1 } })
  assert.deepEqual(kill(g).ways?.others.map((o) => o.words), ['or do the quest, 4 of 12 steps done'], 'the needle, the two steps it covers, the idol')
  assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, g, [MONK]), [], 'a tick on the way not shown is no old step')
  const made = graph([MONK], { ticks: { [`${MONK}|${ROBE}`]: true } })
  assert.equal(must(made.byKey, ROBE).state, 'done')
  const held = graph([MONK], { held: { 'robe of the lost circle': 1 } })
  assert.equal(kill(held).state, 'held')
  assert.deepEqual([questWayLines(kill(held)), questWayLines(kill(held), true)], [[], []], 'held: no choice left to offer')
  assert.ok(held.full?.nodes.filter((n) => [ROBE, BAND, 'i:needle of the void'].includes(n.key)).every((n) => n.state === 'held' || n.state === 'done'), 'both ways read done')
})

test('SAFETY: an item held for the way not shown is never one to sell; nothing is asked for that way either', () => {
  const g = graph([MONK], { held: { 'the idol': 1 } })
  const asks = questPlanItemNeeds(g, [MONK], PACK.items, questCountKey)
  const sell = questPlanSellNeeds(g, [MONK], PACK.items, questCountKey)
  assert.equal(asks.has('the idol'), false)
  assert.ok(questPlanItemKeys(g, [MONK], PACK.items, questCountKey).has('the idol'), 'the watcher still looks at it')
  const need = itemNeedOf('The Idol', sell, new Map(), { held: { 'the idol': 1 } })
  assert.match(questItemWarning({ kind: 'offered', item: 'The Idol', merchant: 'Klok' }, need)?.text ?? '', /^The Idol is needed for Monk Epic Quest \(a way or an optional step not shown\)/)
  assert.equal(itemNeedOf('The Idol', asks, new Map(), { held: {} }), undefined, 'no Keep line for it')
})

test('the plan: the quests that only serve the way not shown stay, each saying what it is optional for and why', () => {
  const plan = graph([MONK, ...CHAIN])
  const why = { page: MONK, instead: 'kill Brother Zephyl or Brother Qwinn' }
  assert.deepEqual(plan.optionalQuests, { 'Monk Headband Quests': why, 'Monk Sash Quests': why, 'Monks of The Whistling Fist': why })
  assert.deepEqual(must(plan.byKey, 'r:Monk Headband Quests').optionalFor, why)
  assert.equal(questOptionalWords(why), 'Optional for Monk Epic Quest: kill Brother Zephyl or Brother Qwinn instead')
  // picked on the quest page, the plan and its overlay follow
  const page = graph([MONK])
  const picked = graph([MONK, ...CHAIN], { ticks: pressed(page, kill(page)) })
  assert.equal(picked.optionalQuests, undefined)
  assert.ok(!picked.nodes.some((n) => n.shortcut === true))
})

test('the page\'s own warning of a severe faction hit counts as a huge loss where the wiki has no figure', () => {
  const fish = waysOn(graph(["Frostbite's Fish"]), 'Koalindl Fish')
  assert.notEqual(fish.kind, 'kill', 'the way with no loss shows first')
  assert.ok(fish.ways?.others.some((o) => o.loss === 'severe faction hit, the page says'), JSON.stringify(fish.ways?.others.map((o) => o.loss)))
})

test('a huge faction loss puts the quest first; don\'t care lifts it; a faction the plan needs counts at any loss', () => {
  const staff = 'Bonethunder Staff Quest'
  const list = (x: Ask = {}): QuestGraphNode => waysOn(graph([staff], x), 'Bayle List II')
  assert.deepEqual([list().kind, questWayLines(list()).map((l) => l.text)], ['hand', ['or kill Mammoth in Surefall Glade', 'lowers Surefall Protected Animals by 300']])
  const ignored = new Set(['surefall protected animals'])
  assert.equal(list({ ignored }).kind, 'kill', 'the other losses are 60')
  // Milea costs the Guards of Qeynos 30: no huge loss, so the kill shows until a planned quest needs
  // one she lowers (Zimel's Blades: Knights of Truth)
  const sisters = 'The Clothspinner Sisters (evil)'
  assert.equal(waysOn(graph([sisters]), 'Monogrammed Cloth').kind, 'kill')
  const cloth = waysOn(graph([sisters], { plan: ["Zimel's Blades (SoulFire)"] }), 'Monogrammed Cloth')
  assert.deepEqual([cloth.kind, cloth.ways?.others[0].loss], ['item', 'lowers Knights of Truth by 30, a faction you need'])
})

test('a kill that has to be done anyway stays beside the quest for its other drop (Rogue Epic Quest)', () => {
  const g = graph(['Rogue Epic Quest'])
  const quill = waysOn(g, 'Cazic Quill')
  assert.deepEqual([quill.kind, quill.ways?.replaces, quill.ways?.others[0].words], ['kill', undefined, 'or do the quest for Cazic Quill, 0 of 5 steps done'])
  const both = graph(['Rogue Epic Quest'], { ticks: pressed(g, quill) })
  assert.ok(both.byKey.has(quill.key) && both.nodes.some((n) => n.npc === 'Vilnius the Small' && n.item === 'Cazic Quill'))
})

test('the steps a page calls optional wait behind the switch; what passes through one is taken from the step before', () => {
  const g = graph([MONK])
  const deep = (x: QuestGraph): boolean => x.nodes.some((n) => n.kind === 'hand' && n.npc === 'Deep')
  assert.deepEqual([g.optionalSteps, deep(g)], [1, false])
  const eye = g.nodes.find((n) => n.npc === 'Astral Projection (Overthere)' && n.kind === 'hand')
  assert.ok(eye?.kids.some((k) => g.byKey.get(k)?.npc === 'Trunt'), 'the Head is Trunt\'s')
  const on = graph([MONK], { optional: true })
  assert.deepEqual([on.optionalSteps, deep(on), on.nodes.length], [1, true, g.nodes.length + 1])
  // a required hand-in takes the pouch the optional talk gives: it stays. A condition is no plain "optional".
  assert.ok(graph(['Rogue Epic Quest']).nodes.some((n) => n.npc === 'Malka Rale'))
  assert.deepEqual(
    [['[OPTIONAL if using Ornate Velium Pendant', undefined], ['Hail Kihun Solstin', undefined], ['Optional ending: kill the prisoner', undefined], ['(optional) Hail Kazen', undefined], ['Find Rykas', 'The Beginning (Optional)']].map(([text, part]) => questPageOptional({ id: '', text: text ?? '', part, optional: true })),
    [false, false, false, true, true]
  )
})

/** A step of the quest is off only by its page's own word, or on a way a box names (a line that only serves one, too). */
function allowed(g: QuestGraph, page: string, n: QuestGraphNode): boolean {
  const s = PACK.details[page]?.steps?.find((x) => x.id === n.step?.id)
  if (s === undefined || questPageOptional(s) || (n.optional === true && n.item === undefined)) return true
  const ways = new Set(g.nodes.flatMap((x) => x.ways?.others.map((o) => o.key) ?? []))
  const seen = new Set<string>()
  const up = (key: string): boolean => {
    if (ways.has(key)) return true
    if (seen.has(key)) return false
    seen.add(key)
    return g.full?.byKey.get(key)?.parents.some(up) === true
  }
  return up(n.key)
}

test('the real files: nothing goes but a way the box offers back and what its page calls optional', () => {
  const said: string[] = []
  for (const page of CAT.keys()) {
    const g = graph([page])
    if (g.full === undefined) continue
    const all = graph([page], { optional: true })
    const offered = g.nodes.some((n) => (n.ways?.others.length ?? 0) > 0)
    const gone = g.full.nodes.filter((n) => !g.byKey.has(n.key))
    said.push(`${page}: ${String(gone.length)}`)
    assert.ok(offered || (g.optionalSteps ?? 0) > 0, `${page}: a control brings it back`)
    if (!offered) assert.equal(all.nodes.length, g.full.nodes.length, `${page}: the switch shows every step`)
    for (const r of Object.values(g.questRootKeys).flat()) assert.ok(g.byKey.has(r), `${page}: its last step`)
    const named = g.nodes.flatMap((n) => [...n.kids, ...n.parents])
    assert.deepEqual(named.filter((k) => !g.byKey.has(k)), [], `${page}: no step names one that went`)
    for (const n of gone) assert.ok(allowed(g, page, n), `${page}: "${n.text ?? n.key}" is gone with no word for it`)
  }
  console.log(`${String(said.length)} quests: ${said.join('; ')}`)
  assert.ok(said.length > 0)
})

test('a box with ways is taller by a line each, over nothing, its lines still level with its neighbours', () => {
  const g = graph([MONK])
  for (const grouped of [false, true]) {
    const lay = layoutQuestGraph(g, { grouped, availWidth: 1270 })
    const k = must(lay.byKey, kill(g).key)
    assert.deepEqual([k.h, k.mid], [66 + 3 * WAY_LINE, 33])
    const over = lay.nodes.flatMap((a) => lay.nodes.filter((b) => a.key < b.key && a.x + a.w > b.x && b.x + b.w > a.x && a.y + a.h > b.y && b.y + b.h > a.y).map((b) => `${a.key} over ${b.key}`))
    assert.deepEqual(over, [])
    const e = lay.edges.find((x) => x.from === k.key)
    assert.equal(e?.y1, k.y + 33)
  }
})

test('one of a run of kills (Shaman Epic Quest): one is drawn under the talk it brings, any of them fills it, none is optional', () => {
  const SHAMAN = 'Shaman Epic Quest'
  const at = (x: Partial<QuestEvidence> = {}): QuestGraph =>
    buildQuestGraph({ quests: [must(CAT, SHAMAN)], catalog: (p) => CAT.get(p), details: PACK.details, items: PACK.items, npcs: PACK.npcs, evidence: { ...EMPTY_QUEST_EVIDENCE, ...x }, options: { countKey: questCountKey } })
  const first = (g: QuestGraph): QuestGraphNode[] => must(g.byKey, talk(g).key).kids.flatMap((k) => g.byKey.get(k) ?? [])
  const talk = (g: QuestGraph): QuestGraphNode => g.nodes.find((n) => n.npc === 'a lesser spirit') ?? assert.fail('the talk')
  const g = at()
  assert.deepEqual(first(g).map((n) => [n.npc, n.optional]), [['Capt Surestout', undefined]], 'the page\'s first')
  assert.deepEqual(questWayLines(first(g)[0], true).map((l) => l.text), ['or 3 others'])
  assert.deepEqual(first(g)[0].ways?.others.map((o) => o.words), ['or kill Blinde the Cutpurse in The Rathe Mountains', 'or kill Peg Leg in Butcherblock Mountains', 'or kill an iksar manslayer in The Field of Bone'])
  const killed = at({ kills: { 'blinde the cutpurse': { ts: 5, npc: 'Blinde the Cutpurse', pet: false } } })
  assert.deepEqual([first(killed).map((n) => [n.npc, n.state]), talk(killed).state], [[['Blinde the Cutpurse', 'done']], 'ready'], 'the one in the log')
  assert.equal(g.optionalSteps, undefined)
})

test('a mark whose line lost the page\'s word: only where the page was read', () => {
  const sword = graph(['The Sword of Nobility'])
  assert.equal(sword.optionalSteps, 6, 'the notes')
  assert.ok(sword.nodes.some((n) => n.item === "Nobleman's Bag"), 'the bag is needed, whatever its mark')
  assert.equal(graph(['Terrorantula Quest']).optionalSteps, undefined)
})
