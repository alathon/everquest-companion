// No duplicates in the drop-database submission (src/main/dropObs/drain.ts, NO DUPLICATES; client.ts
// `submit`'s onSend; the IDs are pinned in tests/dropObsEvents.test.mts), against a scripted wiki that
// keeps what it stores as the real one does (requirements/drop-db-submit.md, the 2026-12-05 trickle
// row; the owner: "batching is fine as long as it doesn't overload and also produce potential
// duplicates"). A batch whose answer was lost goes again exactly (the same ID, the same events, byte
// for byte), even after a restart with its POST in the air; no event is ever put in two batches;
// every event is booked once; the wiki stores each event once and counts each batch once. `fetch` is
// a stub; nothing here reaches a network.

import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createObsClient, type FetchLike } from '../src/main/dropObs/client'
import { drainOnce, newStatusCache, type DrainOutcome } from '../src/main/dropObs/drain'
import { obsEvents, type ObsEvent } from '../src/main/dropObs/events'
import { asState, defaultState, type ObsState } from '../src/main/dropObs/state'
import { resetWikiUsage } from '../src/main/wikiUsage'
import { ACCOUNT, jsonResponse, paramsOf, signInAnswer } from './dropObsWikiFixture.mts'

const T0 = Date.parse('2026-11-23T12:00:00.000Z')
let t = T0
const ctx = { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: T0 }

/** `n` loot events, the newest a minute (plus `from` minutes) before T0, newest first. */
const events = (n: number, from = 0): ObsEvent[] =>
  obsEvents(Array.from({ length: n }, (_, i) => ({ ts: T0 - (from + i + 1) * 60_000, item: `Item ${String(from + i)}`, source: 'a rat', zone: 'Befallen' })), ctx)

/** What the n-th submit meets: its answer lost after the wiki stored it, a receipt that leaves an ID
 *  out, a rate limit, or a batch refused whole (the last two store nothing). */
type Disturb = 'lose' | 'mangle' | 'rate' | 'refuse' | undefined

interface Receipt {
  accepted: string[]
  duplicates: string[]
  conflicts: string[]
}

interface StoringWiki {
  fetch: FetchLike
  /** Every submit POST: when it went and its batch as sent. */
  posts: { at: number; body: string }[]
  /** Stored batches by ID, as first sent. */
  batches: Map<string, string>
  /** Stored events by ID, as first sent. */
  held: Map<string, string>
  /** The batches its rolling hour counted, in order. */
  counted: string[]
  /** Called as a submit arrives, before it is answered. */
  onSubmit: () => void
}

/** A wiki that keeps what it stores (`ObservationRepository::store`): a new batch is stored and
 *  counted once; an exact resend of a stored batch gets its receipt back and is not counted again; an
 *  event ID it holds comes back a duplicate (the same payload) or a conflict (another). */
function storingWiki(script: (n: number) => Disturb): StoringWiki {
  const receipts = new Map<string, Receipt>()
  const w: StoringWiki = { fetch: () => Promise.reject(new Error('unset')), posts: [], batches: new Map(), held: new Map(), counted: [], onSubmit: () => undefined }
  const store = (body: string, batch: { batchId: string; events: { id: string }[] }): Receipt => {
    const r: Receipt = { accepted: [], duplicates: [], conflicts: [] }
    for (const e of batch.events) {
      const json = JSON.stringify(e)
      const prior = w.held.get(e.id)
      if (prior === undefined) w.held.set(e.id, json)
      ;(prior === undefined ? r.accepted : prior === json ? r.duplicates : r.conflicts).push(e.id)
    }
    w.batches.set(batch.batchId, body)
    w.counted.push(batch.batchId)
    return r
  }
  const submit = (body: string): unknown => {
    const what = script(w.posts.length)
    if (what === 'rate') return { error: { code: 'eoz-rate-limit', info: 'slow down' } }
    if (what === 'refuse') return { error: { code: 'eoz-invalid-batch', info: 'bad' } }
    const batch = JSON.parse(body) as { batchId: string; events: { id: string }[] }
    const before = w.batches.get(batch.batchId)
    if (before !== undefined) assert.equal(body, before, 'a batch ID comes back only with its exact payload')
    const r = receipts.get(batch.batchId) ?? store(body, batch)
    receipts.set(batch.batchId, r)
    if (what === 'lose') return null
    const accepted = what === 'mangle' ? r.accepted.slice(1) : r.accepted
    return { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, ...r, accepted, rejected: [] } }
  }
  w.fetch = (url, init) => {
    const p = paramsOf(url, init)
    if (p.operation !== 'submit') return Promise.resolve(jsonResponse(signInAnswer(p)))
    w.posts.push({ at: t, body: p.batch })
    w.onSubmit()
    const answer = submit(p.batch)
    return answer === null ? Promise.reject(new Error('socket hang up')) : Promise.resolve(jsonResponse(answer))
  }
  return w
}

interface Drain {
  state: ObsState
  saves: string[]
  step: () => Promise<DrainOutcome>
  setEvents: (list: ObsEvent[]) => void
}

/** A drain on the fake clock; `from`: a state read back from disk (a restart: a new client, no
 *  session), else a fresh sign-in. */
function drain(wiki: StoringWiki, list: ObsEvent[], from?: ObsState): Drain {
  const state = from ?? { ...defaultState(), enabled: true, username: 'Kaltinril@companion', passwordEnc: 'x' }
  const saves: string[] = []
  let current = list
  const client = createObsClient({ fetch: wiki.fetch, now: () => t, sleep: (ms) => Promise.resolve(void (t += ms)) })
  const deps = {
    state,
    save: () => void saves.push(JSON.stringify(state)),
    client,
    events: () => current,
    credentials: () => Promise.resolve({ username: 'Kaltinril@companion', password: 'pw' }),
    clientVersion: 'everquest-companion/0.1.0-test',
    now: () => t,
    cache: newStatusCache()
  }
  return { state, saves, step: () => drainOnce(deps), setEvents: (l) => (current = l) }
}

const batchIdOf = (body: string): string => (JSON.parse(body) as { batchId: string }).batchId

beforeEach(() => {
  t = T0
  resetWikiUsage()
})

test('A LOST ANSWER WITH THE APP CLOSED MID-SEND: the batch saved before the POST goes again after the restart, byte for byte, 30 s after the lost one, and the wiki counts it once', async () => {
  const wiki = storingWiki((n) => (n === 1 ? 'lose' : undefined))
  const ev = events(3)
  const a = drain(wiki, ev)
  let onDisk = ''
  // The process dies with the first POST in the air: what is on disk is all the restart has.
  wiki.onSubmit = () => void (onDisk ||= a.saves.at(-1) ?? '')
  await a.step()
  const first = wiki.posts[0]
  const from = asState(JSON.parse(onDisk))
  assert.equal(from.inFlight?.batchId, batchIdOf(first.body), 'the batch was on disk before the POST')
  assert.equal(from.lastSubmitAt, first.at, 'and the moment its POST left')
  const b = drain(wiki, ev, from)
  t = first.at + 5000
  assert.equal(await b.step(), 'waiting', 'the restart 5 s later does not resend at once')
  assert.equal(wiki.posts.length, 1)
  assert.equal(b.state.nextAttemptAt, first.at + 30_000)
  t = b.state.nextAttemptAt
  assert.equal(await b.step(), 'sent')
  assert.equal(wiki.posts[1].body, first.body, 'the same batch ID and events, byte for byte')
  assert.deepEqual(wiki.counted, [batchIdOf(first.body)], 'stored and counted once')
  assert.equal(wiki.held.size, 3)
  assert.deepEqual([...b.state.delivered].sort(), [...wiki.held.keys()].sort(), 'each booked once')
})

/** Step the drain until nothing is left, each step when it is due: new loot arrives once 500 went,
 *  and the app restarts (the state read back from its last save) after the 10th submit. */
async function drainAll(wiki: StoringWiki, older: ObsEvent[], newer: ObsEvent[]): Promise<{ run: Drain; outcome: DrainOutcome; restarted: boolean }> {
  let list = older
  let run = drain(wiki, list)
  let restarted = false
  let outcome: DrainOutcome = 'waiting'
  for (let i = 0; i < 100 && outcome !== 'idle'; i++) {
    t = Math.max(t, run.state.nextAttemptAt)
    outcome = await run.step()
    if (list === older && run.state.delivered.length >= 500) run.setEvents((list = [...newer, ...older]))
    if (!restarted && wiki.posts.length >= 10) {
      restarted = true
      run = drain(wiki, list, asState(JSON.parse(run.saves.at(-1) ?? '{}')))
    }
  }
  return { run, outcome, restarted }
}

/** Every batch ID always sent with one payload, and no event in two batches; the distinct batches. */
function distinctBatches(posts: readonly { body: string }[]): number {
  const bodyOf = new Map<string, string>()
  const batchOf = new Map<string, string>()
  for (const { body } of posts) {
    const batch = JSON.parse(body) as { batchId: string; events: { id: string }[] }
    assert.equal(bodyOf.get(batch.batchId) ?? body, body, 'a resend is the batch as it was')
    bodyOf.set(batch.batchId, body)
    for (const e of batch.events) {
      assert.equal(batchOf.get(e.id) ?? batch.batchId, batch.batchId, `${e.id} in two batches`)
      batchOf.set(e.id, batch.batchId)
    }
  }
  return bodyOf.size
}

test('NO DUPLICATES OVER A WHOLE BACKLOG: a lost answer, a receipt leaving an ID out, a rate limit, a batch refused whole, new loot mid-run and a restart; each batch ID always its one payload, no event in two batches, each event booked once, the wiki holding each once', async () => {
  const older = events(1000, 200)
  const newer = events(150)
  const disturbed: Record<number, Disturb> = { 2: 'lose', 4: 'mangle', 6: 'rate', 8: 'refuse' }
  const wiki = storingWiki((n) => disturbed[n])
  // Five already on the wiki, sent from another install: the same IDs and payloads, so duplicates.
  for (const e of older.slice(0, 5)) wiki.held.set(e.id, JSON.stringify(e))
  const { run, outcome, restarted } = await drainAll(wiki, older, newer)
  assert.equal(outcome, 'idle', 'the backlog drained')
  assert.ok(restarted)
  const distinct = distinctBatches(wiki.posts)
  assert.equal(wiki.posts.length, distinct + 3, 'three resends: the lost answer, the short receipt, the rate limit')
  for (let i = 1; i < wiki.posts.length; i++) assert.ok(wiki.posts[i].at - wiki.posts[i - 1].at >= 30_000, 'never two submits under 30 s apart, the restart included')
  // Booked once each: delivered or kept, never both, nothing left out.
  const s = run.state
  const all = [...newer, ...older].map((e) => e.id)
  assert.equal(new Set(s.delivered).size, s.delivered.length, 'no ID delivered twice')
  assert.ok(!s.delivered.some((id) => id in s.kept), 'never both delivered and kept')
  assert.deepEqual([...s.delivered, ...Object.keys(s.kept)].sort(), [...all].sort(), 'every event booked')
  assert.equal(Object.values(s.kept).filter((k) => k.code === 'eoz-invalid-batch').length, 100, 'the refused batch kept whole, never resent')
  // The wiki: each event held once, each stored batch counted once.
  assert.equal(wiki.held.size, all.length - 100)
  for (const id of s.delivered) assert.ok(wiki.held.has(id))
  assert.equal(new Set(wiki.counted).size, wiki.counted.length, 'no batch counted twice')
  assert.equal(wiki.counted.length, distinct - 1, 'every batch but the refused one stored, once')
})
