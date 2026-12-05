// The drop-database client and drain (src/main/dropObs/client.ts, drain.ts) against a scripted fake
// wiki: sign-in, status, the receipt's bookkeeping, a stale token, backoff, and the batch in flight
// resent exactly. `fetch` is a stub; nothing here reaches a network.
// 2026-12-05: the contract check's missing cases (a receipt for another batch or account,
// Retry-After, eoz-capacity, maxlag) and the hourly allowance (requirements/drop-db-submit.md).
// 2026-12-05 trickle row: a batch every 30 s, held across a Sign in again; the no-duplicate
// guarantees over a whole backlog and a restart are in tests/dropObsNoDuplicates.test.mts.

import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createObsClient, type FetchLike } from '../src/main/dropObs/client'
import { WINDOW_SLACK_MS, drainOnce, newStatusCache, type DrainDeps } from '../src/main/dropObs/drain'
import { obsEvents, type ObsEvent } from '../src/main/dropObs/events'
import { defaultState, loadState, saveState, type ObsState } from '../src/main/dropObs/state'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resetWikiUsage, wikiUsageSummary, WIKI_UA } from '../src/main/wikiUsage'

const T0 = Date.parse('2026-11-23T12:00:00.000Z')
let t = T0
const now = (): number => t

interface Seen {
  /** The fake clock when the request went out. */
  at: number
  method: string
  url: string
  params: Record<string, string>
  headers: Record<string, string>
}
type Answer = { status?: number; body?: unknown; cookie?: string; headers?: Record<string, string> } | 'network'
type Handler = (p: Record<string, string>, n: number) => Answer | undefined

let seen: Seen[] = []
let handler: Handler = () => undefined

const ACCOUNT = { id: 42, name: 'Kaltinril' }

/** The wiki's happy answers; a test's handler answers first and falls through to these. */
function happy(p: Record<string, string>): Answer {
  if (p.meta === 'tokens' && p.type === 'login') return { body: { query: { tokens: { logintoken: 'LT+\\' } } }, cookie: 'eqlwiki_session=abc; path=/; HttpOnly' }
  if (p.action === 'login') return { body: { login: { result: 'Success', lgusername: 'Kaltinril' } }, cookie: 'eqlwikiUserID=42; path=/' }
  if (p.meta === 'userinfo') return { body: { query: { userinfo: { id: 42, name: 'Kaltinril', rights: ['eoz-submit-observations'] } } } }
  if (p.meta === 'tokens' && p.type === 'csrf') return { body: { query: { tokens: { csrftoken: 'CSRF+\\' } } } }
  if (p.operation === 'status') return { body: { eozobservations: { schemaVersion: 1, enabled: true, available: true, account: ACCOUNT, limits: { events: 100, bytes: 262144, eventBytes: 4096, hourlyBatches: 120 } } } }
  if (p.operation === 'submit') {
    const batch = JSON.parse(p.batch) as { batchId: string; events: { id: string }[] }
    return { body: { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, accepted: batch.events.map((e) => e.id), duplicates: [], conflicts: [], rejected: [], receivedAt: '2026-11-23T12:00:01Z' } } }
  }
  return { status: 400, body: { error: { code: 'unexpected', info: JSON.stringify(p) } } }
}

const fakeFetch: FetchLike = (url, init) => {
  const params = Object.fromEntries(new URLSearchParams(init.method === 'GET' ? url.split('?')[1] : init.body))
  seen.push({ at: t, method: init.method, url, params, headers: init.headers })
  const n = seen.filter((s) => s.params.action === params.action && s.params.operation === params.operation && s.params.type === params.type).length
  const a = handler(params, n) ?? happy(params)
  if (a === 'network') return Promise.reject(new Error('socket hang up'))
  const headers = new Headers({ 'content-type': 'application/json' })
  if (a.cookie !== undefined) headers.append('set-cookie', a.cookie)
  for (const [k, v] of Object.entries(a.headers ?? {})) headers.set(k, v)
  return Promise.resolve(new Response(JSON.stringify(a.body ?? {}), { status: a.status ?? 200, headers }))
}

const submits = (): Seen[] => seen.filter((s) => s.params.operation === 'submit')

const rows = (n: number, from = 0): { ts: number; item: string; source: string; zone: string }[] =>
  Array.from({ length: n }, (_, i) => ({ ts: T0 - (from + i + 1) * 60_000, item: `Item ${String(from + i)}`, source: 'a rat', zone: 'Befallen' }))

function setup(events: ObsEvent[]): { deps: DrainDeps; state: ObsState; saves: string[] } {
  const state = { ...defaultState(), enabled: true, username: 'Kaltinril@companion', passwordEnc: 'x' }
  const saves: string[] = []
  const client = createObsClient({ fetch: fakeFetch, now, sleep: (ms) => Promise.resolve(void (t += ms)) })
  let list = events
  const deps: DrainDeps = {
    state,
    save: () => saves.push(JSON.stringify(state)),
    client,
    events: () => list,
    credentials: () => Promise.resolve({ username: 'Kaltinril@companion', password: 's3cret-pass' }),
    clientVersion: 'everquest-companion/0.1.0-test',
    now,
    cache: newStatusCache()
  }
  Object.defineProperty(deps, 'setEvents', { value: (e: ObsEvent[]) => (list = e) })
  return { deps, state, saves }
}
const ctx = { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: T0 }
const events = (n: number, from = 0): ObsEvent[] => obsEvents(rows(n, from), ctx)

beforeEach(() => {
  t = T0
  seen = []
  handler = () => undefined
  resetWikiUsage()
})

test('OFF SENDS NOTHING', async () => {
  const { deps, state } = setup(events(3))
  state.enabled = false
  assert.equal(await drainOnce(deps), 'off')
  assert.deepEqual(seen, [])
})

test('THE HAPPY PATH: login token, login, userinfo, csrf, status, submit; cookies carried; the fork named; the password only in a POST body; every request counted', async () => {
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'sent')
  assert.deepEqual(
    seen.map((s) => `${s.method} ${s.params.action}/${s.params.meta ?? s.params.operation ?? ''}`),
    ['GET query/tokens', 'POST login/', 'GET query/userinfo', 'GET query/tokens', 'POST eozobservations/status', 'POST eozobservations/submit']
  )
  for (const s of seen) assert.equal(s.headers['User-Agent'], WIKI_UA)
  for (const s of seen) assert.equal(s.params.maxlag, '5', `${s.params.action} carries maxlag=5`)
  assert.equal(seen[1].headers.Cookie, 'eqlwiki_session=abc', 'the login POST carries the session cookie')
  assert.match(seen[2].headers.Cookie, /eqlwikiUserID=42/)
  assert.equal(seen[1].params.lgtoken, 'LT+\\')
  for (const s of seen.filter((x) => x.method === 'GET')) assert.ok(!s.url.includes('s3cret'), 'no password in a URL')
  const submit = submits()[0].params
  assert.equal(submit.token, 'CSRF+\\')
  assert.equal(submit.assert, 'user')
  assert.equal(submit.assertuser, 'Kaltinril')
  assert.equal(submit.format, 'json')
  assert.equal(submit.formatversion, '2')
  assert.equal(state.delivered.length, 3)
  assert.equal(state.inFlight, null)
  assert.equal(state.lastSubmitAt, submits()[0].at, 'when the submit went out, saved')
  assert.equal(state.nextAttemptAt, submits()[0].at + 30_000, 'the next batch 30 s after this one went out: a trickle, not a burst')
  assert.deepEqual(state.recentBatches, [{ id: JSON.parse(submits()[0].params.batch).batchId, at: state.lastSuccessAt }], 'the batch counts against the hour')
  assert.match(wikiUsageSummary() ?? '', /drop observations 6/)
  assert.ok(!(wikiUsageSummary() ?? '').includes('s3cret'))
  // Requests are spaced a second apart.
  assert.ok(t - T0 >= 5000)
  assert.equal(await drainOnce(deps), 'waiting', 'not before the 30 s are up')
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'idle', 'nothing left: no request')
  assert.equal(seen.length, 6)
})

test('A FAILED LOGIN STOPS SENDING, with the reason, and sends no observation', async () => {
  handler = (p) => (p.action === 'login' ? { body: { login: { result: 'Failed', reason: 'Incorrect username or password entered.' } } } : undefined)
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'stopped')
  assert.equal(state.stopped?.code, 'eqc-login-failed')
  assert.equal(submits().length, 0)
  assert.equal(await drainOnce(deps), 'stopped', 'stays stopped: no more sign-in attempts')
  assert.equal(seen.length, 2)
})

test('THE STATUS SAYS DISABLED: sending stops; not available: retried later', async () => {
  handler = (p) => (p.operation === 'status' ? { body: { eozobservations: { schemaVersion: 1, enabled: false, available: false, account: ACCOUNT, limits: {} } } } : undefined)
  const a = setup(events(2))
  assert.equal(await drainOnce(a.deps), 'stopped')
  assert.equal(a.state.stopped?.code, 'eoz-disabled')
  assert.equal(submits().length, 0)
  handler = (p) => (p.operation === 'status' ? { body: { eozobservations: { schemaVersion: 1, enabled: true, available: false, account: ACCOUNT, limits: {} } } } : undefined)
  const b = setup(events(2))
  assert.equal(await drainOnce(b.deps), 'retry')
  assert.equal(b.state.stopped, null)
  assert.equal(b.state.lastError, 'eoz-schema-unavailable')
})

test('THE RECEIPT BOOKED: accepted and duplicates delivered, conflicts and rejections kept with their codes', async () => {
  const ev = events(4)
  handler = (p) => {
    if (p.operation !== 'submit') return undefined
    const b = JSON.parse(p.batch) as { batchId: string }
    return { body: { eozobservations: { schemaVersion: 1, batchId: b.batchId, account: ACCOUNT, accepted: [ev[0].id], duplicates: [ev[1].id], conflicts: [ev[2].id], rejected: [{ id: ev[3].id, code: 'eoz-invalid-zone' }] } } }
  }
  const { deps, state } = setup(ev)
  assert.equal(await drainOnce(deps), 'sent')
  assert.deepEqual(state.delivered, [ev[0].id, ev[1].id])
  assert.equal(state.kept[ev[2].id].code, 'conflict')
  assert.equal(state.kept[ev[3].id].code, 'eoz-invalid-zone')
  assert.equal(state.kept[ev[3].id].item, ev[3].item)
  assert.equal(state.inFlight, null)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'idle', 'kept events are not resent')
})

test('A RECEIPT THAT DOES NOT ACCOUNT FOR EVERY ID IS NOT BOOKED: the batch stays in flight', async () => {
  const ev = events(3)
  handler = (p) => {
    if (p.operation !== 'submit') return undefined
    const b = JSON.parse(p.batch) as { batchId: string }
    return { body: { eozobservations: { schemaVersion: 1, batchId: b.batchId, account: ACCOUNT, accepted: [ev[0].id], duplicates: [], conflicts: [], rejected: [] } } }
  }
  const { deps, state } = setup(ev)
  assert.equal(await drainOnce(deps), 'retry')
  assert.deepEqual(state.delivered, [])
  assert.equal(state.inFlight?.events.length, 3)
  assert.equal(state.lastError, 'eqc-receipt-incomplete')
})

test('A STALE TOKEN IS REFRESHED ONCE and the submit goes through', async () => {
  handler = (p, n) => (p.operation === 'submit' && n === 1 ? { body: { error: { code: 'badtoken', info: 'Invalid CSRF token.' } } } : undefined)
  const { deps, state } = setup(events(2))
  assert.equal(await drainOnce(deps), 'sent')
  assert.equal(seen.filter((s) => s.params.type === 'csrf').length, 2)
  assert.equal(submits().length, 2)
  assert.equal(submits()[0].params.batch, submits()[1].params.batch)
  assert.equal(state.delivered.length, 2)
})

test('RATE LIMIT BACKS OFF 1, 2, 4 minutes and keeps the batch; a batch refused whole is kept whole', async () => {
  handler = (p) => (p.operation === 'submit' ? { body: { error: { code: 'eoz-rate-limit', info: 'slow down' } } } : undefined)
  const { deps, state } = setup(events(2))
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.failures, 1)
  assert.equal(state.nextAttemptAt - t, 60_000)
  const first = state.inFlight?.batchId
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.nextAttemptAt - t, 120_000)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.nextAttemptAt - t, 240_000)
  assert.equal(state.inFlight?.batchId, first)
  assert.equal(state.stopped, null)
  assert.deepEqual(state.recentBatches, [], 'a refused submit stored nothing: the hour does not count it')
  handler = (p) => (p.operation === 'submit' ? { body: { error: { code: 'eoz-invalid-batch', info: 'bad' } } } : undefined)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'kept')
  assert.equal(state.inFlight, null)
  assert.equal(Object.values(state.kept).filter((k) => k.code === 'eoz-invalid-batch').length, 2)
  assert.equal(state.nextAttemptAt, (submits().at(-1)?.at ?? 0) + 30_000, 'the trickle goes on 30 s after the refused batch, not at once')
})

test('AN UNCERTAIN ANSWER RESENDS THE EXACT BATCH: saved before it was sent, the same ID and payload, even when new loot arrived', async () => {
  handler = (p, n) => (p.operation === 'submit' && n === 1 ? 'network' : undefined)
  const { deps, state, saves } = setup(events(3))
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.lastError, 'eqc-network')
  const saved = JSON.parse(saves[0]) as ObsState
  assert.equal(saved.inFlight?.batchId, state.inFlight?.batchId, 'the batch was on disk before the POST')
  ;(deps as unknown as { setEvents: (e: ObsEvent[]) => void }).setEvents([...events(2, 10), ...events(3)])
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  const [a, b] = submits()
  assert.equal(a.params.batch, b.params.batch, 'byte for byte the same batch')
  assert.equal(state.delivered.length, 3)
  assert.equal(state.inFlight, null)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent', 'the new loot goes in the next batch')
  assert.equal(state.delivered.length, 5)
})

test('NOT SIGNED IN ON THE WIKI SIDE (assertion failed) stops this session', async () => {
  handler = (p) => (p.operation === 'submit' ? { body: { error: { code: 'assertuserfailed', info: 'You are no longer logged in' } } } : undefined)
  const { deps, state } = setup(events(1))
  assert.equal(await drainOnce(deps), 'stopped')
  assert.equal(state.stopped?.code, 'assertuserfailed')
  assert.equal(deps.client.account(), null, 'the session is dropped')
})

test('THE STATE FILE round-trips, leaves no temp file, and a torn or foreign file starts the default (switch off)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-dropobs-'))
  try {
    const file = join(dir, 'wiki-observations.json')
    assert.deepEqual(loadState(file), defaultState(), 'no file: the default')
    const s: ObsState = { ...defaultState(), enabled: true, username: 'A@b', signedInAs: 'A', manual: true, delivered: ['eqc-1234567890'], inFlight: { schemaVersion: 1, batchId: 'eqcb-1234567890', clientVersion: 'v', events: [] } }
    saveState(file, s)
    assert.deepEqual(loadState(file), s)
    assert.deepEqual(readdirSync(dir), ['wiki-observations.json'])
    writeFileSync(file, '{"version":1,"enabled":tr')
    assert.equal(loadState(file).enabled, false)
    writeFileSync(file, '{"version":2,"enabled":true}')
    assert.equal(loadState(file).enabled, false)
    // A file written before the signed-in name existed: no name, so the card asks for a sign-in.
    writeFileSync(file, '{"version":1,"enabled":true,"username":"A@b"}')
    assert.equal(loadState(file).signedInAs, '')
    assert.equal(loadState(file).enabled, true)
    assert.equal(loadState(file).manual, false, 'a switch that was on stays the background trickle it was')
    assert.deepEqual(loadState(file).recentBatches, [], 'a file from before the hourly stamps: none')
    // The hour's stamps survive a restart; junk entries are dropped.
    const stamped: ObsState = { ...defaultState(), recentBatches: [{ id: 'eqcb-1', at: T0 }, { id: 'eqcb-2', at: T0 + 1000 }] }
    saveState(file, stamped)
    assert.deepEqual(loadState(file).recentBatches, stamped.recentBatches)
    writeFileSync(file, JSON.stringify({ version: 1, recentBatches: [{ id: 'eqcb-1', at: T0 }, { id: 7, at: 1 }, { id: 'x' }, null] }))
    assert.deepEqual(loadState(file).recentBatches, [{ id: 'eqcb-1', at: T0 }])
    // When the last batch went out survives a restart; a file from before it reads 0 (no wait).
    saveState(file, { ...defaultState(), lastSubmitAt: T0 })
    assert.equal(loadState(file).lastSubmitAt, T0)
    writeFileSync(file, '{"version":1,"enabled":true}')
    assert.equal(loadState(file).lastSubmitAt, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// ---- 2026-11-29: kills, titles and the catalog version on events not yet sent, never on sent ones ----

test('A FIELD ADDED LATER NEVER REACHES A SENT ID: the batch in flight goes as saved, a delivered ID is never rebuilt and resent', async () => {
  handler = (p, n) => (p.operation === 'submit' && n === 1 ? 'network' : undefined)
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'retry')
  const titled = { ...ctx, titles: { zone: () => 'Befallen', npc: () => 'A Rat', item: () => undefined }, catalogVersion: 'everquest-companion-wiki/2026-11-30T00:30:07.147Z' }
  const rebuilt = obsEvents(rows(3), titled)
  assert.deepEqual(rebuilt.map((e) => e.id), events(3).map((e) => e.id), 'the same IDs with the new fields')
  ;(deps as unknown as { setEvents: (e: ObsEvent[]) => void }).setEvents(rebuilt)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  const [a, b] = submits()
  assert.equal(a.params.batch, b.params.batch, 'the retry is the saved batch, without the new fields')
  assert.ok(!b.params.batch.includes('zoneTitle'))
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'idle', 'delivered IDs are not sent again with their new payload')
  assert.equal(submits().length, 2)
})

test('KILLS go in the same batches; a refused kill is kept as a kill', async () => {
  const kills = obsEvents([], ctx, [{ ts: T0 - 30_000, npc: 'a gnoll', zone: 'Blackburrow' }, { ts: T0 - 90_000, npc: 'a rat', zone: 'Befallen' }])
  const ev = [...kills, ...events(1)].sort((x, y) => (x.observedAt < y.observedAt ? 1 : -1))
  handler = (p) => {
    if (p.operation !== 'submit') return undefined
    const batch = JSON.parse(p.batch) as { batchId: string; events: { id: string; kind: string }[] }
    const refused = batch.events.find((e) => e.kind === 'kill')?.id ?? ''
    return { body: { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, accepted: batch.events.map((e) => e.id).filter((id) => id !== refused), duplicates: [], conflicts: [], rejected: [{ id: refused, code: 'eoz-unknown-npc' }] } } }
  }
  const { deps, state } = setup(ev)
  assert.equal(await drainOnce(deps), 'sent')
  const sent = JSON.parse(submits()[0].params.batch) as { events: { kind: string }[] }
  assert.deepEqual(sent.events.map((e) => e.kind), ['kill', 'loot', 'kill'], 'newest first, loot and kills together')
  assert.equal(state.delivered.length, 2)
  const kept = Object.values(state.kept)
  assert.equal(kept.length, 1)
  assert.deepEqual({ ...kept[0] }, { code: 'eoz-unknown-npc', observedAt: kills[0].observedAt, npc: 'a gnoll', item: '', kill: true })
})

// ---- 2026-12-05: the contract check's missing cases, maxlag, and the hourly allowance ----

const submitError = (code: string, extra: { status?: number; headers?: Record<string, string> } = {}): Handler => (p) =>
  p.operation === 'submit' ? { status: extra.status ?? 200, headers: extra.headers, body: { error: { code, info: code } } } : undefined

test('A RECEIPT FOR ANOTHER BATCH OR ANOTHER ACCOUNT IS NOT BOOKED: nothing delivered, the batch stays in flight for an exact resend', async () => {
  for (const [wrong, code] of [
    [{ batchId: 'eqcb-someone-elses-batch' }, 'eqc-receipt-batch'],
    [{ account: { id: 7, name: 'Someone' } }, 'eqc-receipt-account']
  ] as const) {
    seen = []
    handler = (p) => {
      if (p.operation !== 'submit') return undefined
      const b = JSON.parse(p.batch) as { batchId: string; events: { id: string }[] }
      return { body: { eozobservations: { schemaVersion: 1, batchId: b.batchId, account: ACCOUNT, accepted: b.events.map((e) => e.id), duplicates: [], conflicts: [], rejected: [], ...wrong } } }
    }
    const { deps, state } = setup(events(3))
    assert.equal(await drainOnce(deps), 'retry', code)
    assert.equal(state.lastError, code)
    assert.deepEqual(state.delivered, [])
    assert.deepEqual(state.kept, {})
    assert.equal(state.inFlight?.events.length, 3)
    assert.equal(state.recentBatches.length, 1, 'the wiki answered: it may hold the batch, so the hour counts it')
    handler = () => undefined
    t = state.nextAttemptAt
    assert.equal(await drainOnce(deps), 'sent')
    const [a, b] = submits()
    assert.equal(a.params.batch, b.params.batch, 'the same batch, byte for byte')
    assert.equal(state.recentBatches.length, 1, 'one batch, counted once')
  }
})

test("RETRY-AFTER LENGTHENS THE BACKOFF, never shortens it, and is kept past the backoff's hour", async () => {
  handler = submitError('ratelimited', { status: 429, headers: { 'retry-after': '600' } })
  const a = setup(events(2))
  assert.equal(await drainOnce(a.deps), 'retry')
  assert.equal(a.state.lastError, 'eqc-http-429')
  assert.equal(a.state.nextAttemptAt - t, 600_000, 'ten minutes, as the wiki said, not the one-minute backoff')
  assert.ok(a.state.inFlight !== null)
  handler = submitError('x', { status: 503, headers: { 'retry-after': '10' } })
  const b = setup(events(2))
  assert.equal(await drainOnce(b.deps), 'retry')
  assert.equal(b.state.nextAttemptAt - t, 60_000, 'a shorter Retry-After does not cut the backoff')
  handler = submitError('x', { status: 503, headers: { 'retry-after': '7200' } })
  const c = setup(events(2))
  assert.equal(await drainOnce(c.deps), 'retry')
  assert.equal(c.state.nextAttemptAt - t, 7_200_000, 'two hours when the wiki says two hours')
})

test('EOZ-CAPACITY BACKS OFF AND KEEPS THE BATCH: no stop, nothing refused, the same batch later', async () => {
  handler = submitError('eoz-capacity')
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.lastError, 'eoz-capacity')
  assert.equal(state.stopped, null)
  assert.deepEqual(state.kept, {})
  assert.equal(state.failures, 1)
  assert.equal(state.nextAttemptAt - t, 60_000)
  assert.deepEqual(state.recentBatches, [], 'refused before it was stored: not counted')
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.nextAttemptAt - t, 120_000, 'then two minutes')
  handler = () => undefined
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  assert.equal(new Set(submits().map((x) => x.params.batch)).size, 1, 'three tries of one batch')
  assert.equal(state.delivered.length, 3)
})

test('MAXLAG (the database lags past 5 s): a backoff, the Retry-After when longer, and the exact batch again; at sign-in it is no stop', async () => {
  handler = submitError('maxlag', { headers: { 'retry-after': '5' } })
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.lastError, 'maxlag')
  assert.equal(state.stopped, null)
  assert.equal(state.nextAttemptAt - t, 60_000, "MediaWiki's 5 s Retry-After is shorter than the minute")
  handler = submitError('maxlag', { headers: { 'retry-after': '900' } })
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'retry')
  assert.equal(state.nextAttemptAt - t, 900_000)
  handler = () => undefined
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  const sent = submits().map((x) => x.params.batch)
  assert.equal(sent.length, 3)
  assert.equal(new Set(sent).size, 1, 'never rebuilt')
  // The login token read lagging is the same: try later, no stop.
  handler = (p) => (p.meta === 'tokens' && p.type === 'login' ? { headers: { 'retry-after': '5' }, body: { error: { code: 'maxlag', info: 'Waiting for a database server: 6 seconds lagged.' } } } : undefined)
  const b = setup(events(1))
  assert.equal(await drainOnce(b.deps), 'retry')
  assert.equal(b.state.stopped, null)
  assert.equal(b.state.lastError, 'maxlag')
})

const HOUR = 3_600_000
const stamps = (n: number, from: number, every: number): { id: string; at: number }[] => Array.from({ length: n }, (_, i) => ({ id: `eqcb-old-${String(i).padStart(4, '0')}`, at: from + i * every }))

test('THE HOUR IS FULL: no submit until its oldest batch leaves, then the next goes at once', async () => {
  const { deps, state } = setup(events(3))
  state.recentBatches = stamps(120, T0 - 50 * 60_000, 1000)
  assert.equal(await drainOnce(deps), 'waiting')
  assert.equal(submits().length, 0)
  assert.equal(state.inFlight, null, 'no batch built while it cannot go')
  assert.equal(state.nextAttemptAt, T0 - 50 * 60_000 + HOUR + WINDOW_SLACK_MS)
  assert.equal(state.failures, 0, 'a full hour is no failure')
  assert.equal(state.lastError, null)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  assert.equal(state.recentBatches.length, 120, 'the oldest left, this one came in')
  assert.ok(!state.recentBatches.some((b) => b.id === 'eqcb-old-0000'))
})

test('AN UNCERTAIN SUBMIT COUNTS AGAINST THE HOUR (the wiki may hold it), and its exact resend goes even when the hour is otherwise full', async () => {
  handler = (p, n) => (p.operation === 'submit' && n === 1 ? 'network' : undefined)
  const { deps, state } = setup(events(3))
  assert.equal(await drainOnce(deps), 'retry')
  const id = state.inFlight?.batchId ?? ''
  assert.deepEqual(state.recentBatches.map((b) => b.id), [id])
  // 119 more fill the hour: a NEW batch could not go, but this one is already counted.
  state.recentBatches = [...stamps(119, T0 - 30 * 60_000, 1000), ...state.recentBatches]
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  assert.equal(state.recentBatches.filter((b) => b.id === id).length, 1, 'stamped once, at its later time')
  assert.equal(state.recentBatches.find((b) => b.id === id)?.at, state.lastSuccessAt, 'the later of its two tries')
  assert.equal(state.recentBatches.length, 120)
  assert.ok(state.nextAttemptAt >= T0 - 30 * 60_000 + HOUR + WINDOW_SLACK_MS, 'the next new batch waits for the hour')
})

// ---- 2026-12-05 trickle row: the 30 s held across a Sign in again ----

test('THE 30 S HOLD ACROSS A SIGN IN AGAIN (which clears the retry time): the next batch waits the rest of them', async () => {
  const { deps, state } = setup(events(150))
  assert.equal(await drainOnce(deps), 'sent')
  const first = submits()[0].at
  assert.equal(state.lastSubmitAt, first)
  state.nextAttemptAt = 0
  t += 5000
  assert.equal(await drainOnce(deps), 'waiting', 'no submit 5 s after the last')
  assert.equal(submits().length, 1)
  assert.equal(state.nextAttemptAt, first + 30_000)
  t = state.nextAttemptAt
  assert.equal(await drainOnce(deps), 'sent')
  assert.ok(submits()[1].at - first >= 30_000)
})
