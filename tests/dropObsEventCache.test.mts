// The drop upload's held event build (src/main/dropObs/eventCache.ts): built once, then only for the
// rows a read adds. THE LAW: every answer equals `obsEvents` over the same inputs, the same events in
// the same order (docs/community/audits/2026-12-05-perf-check.md).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEventCache, ROWS_PER_SLICE } from '../src/main/dropObs/eventCache'
import { obsEvents, type EventContext, type KillRowIn, type LootRowIn } from '../src/main/dropObs/events'
import type { TitleResolver } from '../src/main/dropObs/titles'

const NOW = Date.parse('2026-12-05T12:00:00.000Z')
const base: EventContext = { server: 'oggok', character: 'Drywrought', players: new Set(['drywrought']), now: NOW, catalogVersion: 'everquest-companion-wiki/x' }
const noPause = (): Promise<void> => Promise.resolve()

/** A resolver that counts what it is asked: one item title per loot row built into an event. */
function countingTitles(): TitleResolver & { items: number } {
  const t = { items: 0, zone: (z: string) => (z === 'Befallen' ? 'Befallen' : undefined), npc: () => undefined, item: (i: string) => { t.items += 1; return i === 'Bone Chips' ? 'Bone Chips' : undefined } }
  return t
}

const loot = (i: number, over: Partial<LootRowIn> = {}): LootRowIn => ({ ts: NOW - 3_600_000 + i * 1000, item: `Item ${String(i % 7)}`, source: 'a rat', zone: 'Befallen', ...over })
const kill = (i: number, over: Partial<KillRowIn> = {}): KillRowIn => ({ ts: NOW - 3_600_000 + i * 1000, npc: 'a gnoll', zone: 'Blackburrow', ...over })

type Cache = ReturnType<typeof createEventCache>

/** The cache's answer for these inputs equals the full build's (copies handed in, as a read hands in new arrays). */
async function same(cache: Cache, read: { rows: LootRowIn[]; ctx: EventContext; kills: KillRowIn[] }, note: string): Promise<void> {
  assert.deepEqual(await cache.events([...read.rows], read.ctx, [...read.kills]), obsEvents(read.rows, read.ctx, read.kills), note)
}

test('ONLY THE ROWS A READ ADDS ARE BUILT, and the answer is the full build', async () => {
  const titles = countingTitles()
  const ctx = { ...base, titles }
  const cache = createEventCache(noPause)
  const rows = Array.from({ length: 50 }, (_, i) => loot(i))
  await same(cache, { rows, ctx, kills: [] }, 'first read')
  rows.push(loot(50), loot(51))
  const asked = titles.items
  const got = await cache.events([...rows], ctx, [])
  assert.equal(titles.items - asked, 2, 'two new rows, two rows built')
  assert.deepEqual(got, obsEvents(rows, ctx))
})

test('NOTHING NEW: the same answer back, nothing built', async () => {
  const titles = countingTitles()
  const ctx = { ...base, titles }
  const cache = createEventCache(noPause)
  const rows = [loot(1), loot(2)]
  const first = await cache.events([...rows], ctx, [kill(1)])
  const asked = titles.items
  const second = await cache.events([...rows], { ...ctx, now: NOW + 5000 }, [kill(1)])
  assert.equal(second, first)
  assert.equal(titles.items, asked)
})

test('THREE IDENTICAL ROWS SPLIT ACROSS TWO READS are three events with the full build\'s IDs', async () => {
  const cache = createEventCache(noPause)
  const chip = (): LootRowIn => ({ ts: NOW - 60_000, item: 'Bone Chips', source: 'a rat', zone: 'Befallen' })
  const rows = [chip(), chip()]
  await same(cache, { rows, ctx: base, kills: [] }, 'two')
  rows.push(chip())
  await same(cache, { rows, ctx: base, kills: [] }, 'the third')
  const kills = [kill(5), kill(5)]
  await same(cache, { rows, ctx: base, kills }, 'two kills of one name at one second')
  kills.push(kill(5))
  await same(cache, { rows, ctx: base, kills }, 'a third kill')
  assert.equal(new Set(obsEvents(rows, base, kills).map((e) => e.id)).size, 6)
})

test('THE CLOCK: a row left out as future is built again once the clock reaches it; a clock set back leaves rows out as the full build does', async () => {
  const cache = createEventCache(noPause)
  const rows = [loot(1), { ...loot(2), ts: NOW + 120_000 }]
  await same(cache, { rows, ctx: base, kills: [] }, 'a row two minutes ahead is left out')
  await same(cache, { rows, ctx: { ...base, now: NOW + 90_000 }, kills: [] }, 'the clock reached it')
  const later = [loot(1), loot(2), { ...loot(3), ts: NOW + 30_000 }]
  const cache2 = createEventCache(noPause)
  await same(cache2, { rows: later, ctx: { ...base, now: NOW + 60_000 }, kills: [] }, 'every row in')
  await same(cache2, { rows: later, ctx: { ...base, now: NOW - 3_600_000 }, kills: [] }, 'the clock set back an hour')
  await same(cache2, { rows: [...later, loot(4)], ctx: { ...base, now: NOW - 3_600_000 }, kills: [] }, 'and a row added at that clock')
})

test('ANY OTHER CHANGE BUILDS AGAIN: a changed row, a cleared ledger, a new group member, another character, another catalog', async () => {
  const cache = createEventCache(noPause)
  const rows = Array.from({ length: 20 }, (_, i) => loot(i, { source: i === 3 ? 'Bob' : 'a rat' }))
  await same(cache, { rows, ctx: base, kills: [kill(1)] }, 'first')
  rows[5] = { ...rows[5], count: 2 }
  await same(cache, { rows, ctx: base, kills: [kill(1)] }, 'an earlier row changed')
  await same(cache, { rows: rows.slice(0, 4), ctx: base, kills: [kill(1)] }, 'the ledger shorter')
  await same(cache, { rows, ctx: { ...base, players: new Set(['drywrought', 'bob']) }, kills: [kill(1), kill(2, { npc: 'Bob' })] }, 'Bob joined the group')
  await same(cache, { rows, ctx: { ...base, character: 'Other' }, kills: [kill(1)] }, 'another character')
  await same(cache, { rows, ctx: { ...base, server: 'rivervale' }, kills: [kill(1)] }, 'another server')
  await same(cache, { rows, ctx: { ...base, catalogVersion: 'everquest-companion-wiki/y' }, kills: [kill(1)] }, 'another catalog')
  await same(cache, { rows, ctx: { ...base, titles: countingTitles() }, kills: [kill(1)] }, 'another resolver')
  await same(cache, { rows, ctx: base, kills: [kill(2), kill(1)] }, 'the kills reordered')
})

test('A BUILD LONGER THAN A SLICE pauses between slices and answers the full build', async () => {
  let pauses = 0
  const cache = createEventCache(() => {
    pauses += 1
    return Promise.resolve()
  })
  const rows = Array.from({ length: ROWS_PER_SLICE * 2 + 5 }, (_, i) => loot(i, { item: `Item ${String(i)}` }))
  const kills = Array.from({ length: ROWS_PER_SLICE + 1 }, (_, i) => kill(i, { npc: `mob ${String(i)}` }))
  await same(cache, { rows, ctx: base, kills }, 'sliced')
  assert.equal(pauses, 4, 'two pauses in the loot, one between the sides, one in the kills')
})

test('READS IN FLIGHT TOGETHER run one after the other, each answered as its own full build', async () => {
  const cache = createEventCache(() => new Promise((resolve) => setImmediate(resolve)))
  const a = Array.from({ length: ROWS_PER_SLICE + 10 }, (_, i) => loot(i))
  const b = [...a, loot(ROWS_PER_SLICE + 10), loot(ROWS_PER_SLICE + 11)]
  const c = a.slice(0, 7)
  const [ga, gb, gc] = await Promise.all([cache.events(a, base, []), cache.events(b, base, [kill(1)]), cache.events(c, base, [])])
  assert.deepEqual(ga, obsEvents(a, base, []))
  assert.deepEqual(gb, obsEvents(b, base, [kill(1)]))
  assert.deepEqual(gc, obsEvents(c, base, []))
})

test('A BUILD THAT THROWS leaves nothing held: the next read answers the full build', async () => {
  const cache = createEventCache(noPause)
  const rows = [loot(1), loot(2)]
  await same(cache, { rows, ctx: base, kills: [] }, 'first')
  let fail = true
  const flaky: TitleResolver = { zone: () => undefined, npc: () => undefined, item: () => { if (fail) throw new Error('boom'); return undefined } }
  await assert.rejects(cache.events([...rows, loot(3)], { ...base, titles: flaky }, []))
  fail = false
  await same(cache, { rows: [...rows, loot(3)], ctx: { ...base, titles: flaky }, kills: [] }, 'after the throw')
  await same(cache, { rows: [...rows, loot(3), loot(4)], ctx: { ...base, titles: flaky }, kills: [] }, 'and a row after it')
})

/** A seeded walk: the reads a drain sees, with the odd ledger change between them. */
test('A SEEDED WALK OF 400 READS equals the full build after every one', async () => {
  let seed = 20261205
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }
  const cache = createEventCache(noPause)
  let rows: LootRowIn[] = []
  let kills: KillRowIn[] = []
  let ctx: EventContext = { ...base, titles: countingTitles() }
  const sources = ['a rat', 'a  rat', 'Bob', 'Reward Chest', '', 'a gnoll scout']
  const items = ['Bone Chips', 'Rat Ears', 'Shin Greaves +2', 'Rusty Dagger from Reward Chest']
  /** A loot row of the kinds a ledger holds: unsendable ones, repeats at one second, the odd future stamp. */
  const randomRow = (now: number): LootRowIn => {
    const ts = now - rand(600) * 1000 + (rand(30) === 0 ? 180_000 : 0)
    const count = rand(8) === 0 ? { count: rand(3) + 1 } : {}
    const destroyed = rand(20) === 0 ? { disposition: 'destroyed' } : {}
    return { ts, item: items[rand(items.length)], source: sources[rand(sources.length)], zone: rand(9) === 0 ? '' : 'Befallen', ...count, ...destroyed }
  }
  for (let step = 0; step < 400; step++) {
    const roll = rand(100)
    if (roll < 55) {
      for (let k = rand(4); k >= 0; k--) rows.push(randomRow(ctx.now))
    } else if (roll < 75) {
      kills.push({ ts: ctx.now - rand(60) * 1000, npc: rand(10) === 0 ? 'Bob' : 'a gnoll', zone: 'Blackburrow' })
    } else if (roll < 85) {
      ctx = { ...ctx, now: ctx.now + rand(120_000) - (rand(10) === 0 ? 400_000 : 0) }
    } else if (roll < 89) {
      ctx = { ...ctx, players: rand(2) === 0 ? new Set(['drywrought', 'bob']) : new Set(['drywrought']) }
    } else if (roll < 92 && rows.length > 0) {
      const i = rand(rows.length)
      rows = rows.map((r, j) => (j === i ? { ...r, item: 'Changed' } : r))
    } else if (roll < 94) {
      rows = rows.slice(0, rand(rows.length + 1))
      kills = kills.slice(0, rand(kills.length + 1))
    }
    assert.deepEqual(await cache.events([...rows], ctx, [...kills]), obsEvents(rows, ctx, kills), `step ${String(step)}`)
  }
})
