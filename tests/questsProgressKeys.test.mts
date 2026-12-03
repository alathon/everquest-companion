// Stored progress keyed by the wiki page id (plan D19): shared/quests/questProgressKeys.ts and the
// carry-over edit `rekeyQuestProgress`. A renamed page keeps its plan, pins, ticks and start-over time.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import {
  decodePage,
  decodeQuestProgress,
  decodeTickKey,
  encodePage,
  encodeTickKey,
  legacyRekeyMap,
  pinToggles,
  planRemovals,
  questIdMaps,
  startOverPages,
  tickWrites
} from '../src/shared/quests/questProgressKeys'
import { nodeTickKeys, rekeyQuestProgress } from '../src/shared/quests/questProgressStore'
import type { QuestProgressState } from '../src/shared/quests/types'
import { FIERY, TORRID, ZIMEL, detailWith, details, entry, fiery, input, step, torrid, zimel } from './questsGraphFixtures.mts'

const ID: Record<string, number> = { [ZIMEL]: 15206, [TORRID]: 15207, Nameless: 77, 'Priest Armor': 88 }
const pageToId = new Map(Object.entries(ID))
const idToTitle = new Map(Object.entries(ID).map(([p, id]) => [id, p]))

/** Every tick key the graph can write, over the fixtures' key shapes (steps, roots, pieces, sub-quests, coin, gates). */
function realTickKeys(): string[] {
  const nameless = entry('Nameless', { giver: 'Gus', rewards: [{ name: 'Hat' }], coin: '5 gold' })
  const armor = entry('Priest Armor', { giver: 'Elder', rewards: [{ name: 'Helm' }, { name: 'Boots' }] })
  const extra = {
    ...details,
    Nameless: detailWith([
      step({ id: 'talk', kind: 'talk', text: 'Hail Gus', npc: 'Gus' }),
      step({ id: 'give', kind: 'give', text: 'Give', npc: 'Gus', gives: [{ item: 'Shell' }], receives: ['Hat'], gate: { standing: 'Amiable', text: 'amiable' } })
    ]),
    'Priest Armor': detailWith([
      step({ id: 'h', part: 'Helm', kind: 'give', text: 'Helm', npc: 'Elder', gives: [{ item: 'Helm Mold' }], receives: ['Helm'] }),
      step({ id: 'b', part: 'Boots', kind: 'give', text: 'Boots', npc: 'Elder', gives: [{ item: 'Boot Mold' }], receives: ['Boots'] })
    ])
  }
  const graphs = [
    buildQuestGraph(input([zimel, fiery, torrid], { inPlan: new Set([ZIMEL, FIERY, TORRID]) })),
    buildQuestGraph(input([torrid], { open: { ['q:' + ZIMEL]: true } })),
    buildQuestGraph(input([torrid])),
    buildQuestGraph(input([nameless, armor], { details: extra }))
  ]
  return [...new Set(graphs.flatMap((g) => g.nodes.flatMap((n) => nodeTickKeys(n))))]
}

test('every real tick key survives the round trip; a page with an id never stores its title', () => {
  const keys = realTickKeys()
  assert.ok(keys.length > 30, String(keys.length))
  for (const p of ['s:', 'r:', 'q:', 'c:', 'g:@', 'g:', 'i:']) assert.ok(keys.some((k) => k.includes('|' + p)), 'covers ' + p)
  assert.ok(keys.some((k) => k.includes('|r:Priest Armor#')), 'covers an armour piece root')
  for (const k of keys) {
    const enc = encodeTickKey(k, pageToId)
    assert.equal(decodeTickKey(enc, idToTitle), k, k)
    const page = k.slice(0, k.indexOf('|'))
    if (pageToId.has(page)) {
      assert.ok(enc.startsWith('#'), enc)
      assert.ok(!enc.includes(page), `${enc} still names ${page}`)
    } else {
      assert.equal(enc, k, 'a page with no id keeps its key')
    }
  }
})

test('the stored forms', () => {
  assert.equal(encodePage(ZIMEL, pageToId), '#15206')
  assert.equal(encodePage(FIERY, pageToId), FIERY)
  assert.equal(encodeTickKey(`${ZIMEL}|s:${ZIMEL}:st3`, pageToId), '#15206|s:~:st3')
  assert.equal(encodeTickKey(`${TORRID}|q:${ZIMEL}`, pageToId), '#15207|q:#15206')
  assert.equal(encodeTickKey('Priest Armor|r:Priest Armor#helm', pageToId), '#88|r:~#helm')
  assert.equal(encodeTickKey(`${ZIMEL}|i:note`, pageToId), '#15206|i:note')
  assert.equal(encodeTickKey('Nameless|g:@Nameless:Amiable', pageToId), '#77|g:@~:Amiable')
  assert.equal(encodeTickKey(`${ZIMEL}|g:Knights of Truth:Warmly`, pageToId), '#15206|g:Knights of Truth:Warmly')
})

test('a renamed page: same id, new title, and the plan, pin, tick and start-over all follow', () => {
  const stored: QuestProgressState = {
    plan: ['#15206'],
    pins: ['#15206'],
    ticks: { '#15206|s:~:st3': true, '#15206|r:~': false, '#15207|q:#15206': true },
    since: { '#15206': 500 }
  }
  const renamed = new Map([...idToTitle, [15206, 'Zimel and the SoulFire']])
  const d = decodeQuestProgress(stored, renamed)
  assert.deepEqual(d.plan, ['Zimel and the SoulFire'])
  assert.deepEqual(d.pins, ['Zimel and the SoulFire'])
  assert.deepEqual(d.since, { 'Zimel and the SoulFire': 500 })
  assert.deepEqual(d.ticks, {
    'Zimel and the SoulFire|s:Zimel and the SoulFire:st3': true,
    'Zimel and the SoulFire|r:Zimel and the SoulFire': false,
    [`${TORRID}|q:Zimel and the SoulFire`]: true
  })
})

test('an id the catalog no longer knows stays visible as it is; nothing is dropped', () => {
  const d = decodeQuestProgress({ plan: ['#999'], pins: [], ticks: { '#999|s:~:a': true } }, idToTitle)
  assert.deepEqual(d.plan, ['#999'])
  assert.deepEqual(d.ticks, { '#999|s:~:a': true })
  assert.equal(decodePage('#999', idToTitle), '#999')
  assert.equal(decodePage('Plain Title', idToTitle), 'Plain Title')
})

test('legacy title-keyed progress is carried over once; what has no id stays; duplicates merge', () => {
  const legacy: QuestProgressState = {
    plan: [ZIMEL, FIERY, '#15206'],
    pins: [ZIMEL],
    ticks: { [`${ZIMEL}|s:${ZIMEL}:st3`]: true, [`${ZIMEL}|i:note`]: false, '#15206|i:note': true, [`${FIERY}|i:x`]: true },
    since: { [ZIMEL]: 900, '#15206': 400 }
  }
  const map = legacyRekeyMap(legacy, pageToId)
  assert.deepEqual(map, { [ZIMEL]: '#15206', [`${ZIMEL}|s:${ZIMEL}:st3`]: '#15206|s:~:st3', [`${ZIMEL}|i:note`]: '#15206|i:note' })
  const after = rekeyQuestProgress(legacy, map)
  assert.deepEqual(after.plan, ['#15206', FIERY])
  assert.deepEqual(after.pins, ['#15206'])
  assert.deepEqual(after.since, { '#15206': 900 })
  assert.deepEqual(after.ticks, { '#15206|s:~:st3': true, '#15206|i:note': true, [`${FIERY}|i:x`]: true })
  // the steady state: entries with no id leave nothing to ask for
  assert.deepEqual(legacyRekeyMap(after, pageToId), {})
  // the tab reads the same thing before and after
  assert.deepEqual(decodeQuestProgress(after, idToTitle).plan, decodeQuestProgress(legacy, idToTitle).plan)
})

test('rekey takes a tick-key prefix too', () => {
  const s = rekeyQuestProgress({ plan: [], pins: [], ticks: { 'Old|i:a': true, 'Old|i:b': false } }, { 'Old|': '#5|' })
  assert.deepEqual(s.ticks, { '#5|i:a': true, '#5|i:b': false })
})

test('writes reach the id form, and taking away also reaches a legacy title entry', () => {
  const stored: QuestProgressState = { plan: [ZIMEL, '#15206'], pins: [ZIMEL], ticks: { [`${ZIMEL}|i:note`]: true }, since: {} }
  assert.deepEqual(planRemovals(ZIMEL, stored, pageToId), ['#15206', ZIMEL])
  assert.deepEqual(pinToggles(ZIMEL, stored, pageToId), [ZIMEL])
  assert.deepEqual(pinToggles(TORRID, stored, pageToId), ['#15207'])
  assert.deepEqual(startOverPages(ZIMEL, stored, pageToId), ['#15206', ZIMEL])
  assert.deepEqual(startOverPages(TORRID, stored, pageToId), ['#15207'])
  assert.deepEqual(tickWrites([`${ZIMEL}|i:note`, `${FIERY}|i:x`], stored, pageToId), { set: ['#15206|i:note', `${FIERY}|i:x`], clear: [`${ZIMEL}|i:note`] })
})

test('the id table comes from the details\' pageId', () => {
  const m = questIdMaps({ A: { pageId: 1 }, B: {} })
  assert.deepEqual([...m.pageToId], [['A', 1]])
  assert.deepEqual([...m.idToTitle], [[1, 'A']])
})
