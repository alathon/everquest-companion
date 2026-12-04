// The drain's pace on a fake clock (src/main/dropObs/drain.ts `startDrainLoop`, `batchSpacingMs`;
// requirements/drop-db-submit.md, 2026-11-28 row). The installed app's wiki-requests.jsonl showed one
// batch a MINUTE: the next attempt was due 30 s after the answer came back, the caller stepped on a
// fixed 30 s interval, and every step landed a few ms early and waited one more. Here the loop runs
// on node:test's fake timers against a scripted wiki (no network) whose submit answers take 2 s,
// with a step that takes a moment to read the loot first, the way the service's does. Pacing from
// the answer, or a timer that does not wait for the due moment, both push the gaps past 31 s.

import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createObsClient, type FetchLike } from '../src/main/dropObs/client'
import { IDLE_RECHECK_MS, batchSpacingMs, drainOnce, newStatusCache, startDrainLoop, stillIdle, type DrainDeps } from '../src/main/dropObs/drain'
import { obsEvents } from '../src/main/dropObs/events'
import { defaultState } from '../src/main/dropObs/state'
import { resetWikiUsage } from '../src/main/wikiUsage'

const T0 = Date.parse('2026-11-28T12:00:00.000Z')
const ACCOUNT = { id: 42, name: 'Kaltinril' }
const SUBMIT_LATENCY_MS = 2000

interface Wiki {
  hourlyBatches: number
  /** Submits (1-based) the wiki answers with a rate-limit. */
  rateLimited: Set<number>
  submitTimes: number[]
}

function fakeWiki(w: Wiki): FetchLike {
  return (url, init) => {
    const p = Object.fromEntries(new URLSearchParams(init.method === 'GET' ? url.split('?')[1] : init.body))
    let body: unknown = {}
    if (p.meta === 'tokens') body = { query: { tokens: { logintoken: 'LT', csrftoken: 'CSRF' } } }
    else if (p.action === 'login') body = { login: { result: 'Success', lgusername: 'Kaltinril' } }
    else if (p.meta === 'userinfo') body = { query: { userinfo: { id: 42, name: 'Kaltinril', rights: [] } } }
    else if (p.operation === 'status')
      body = { eozobservations: { schemaVersion: 1, enabled: true, available: true, account: ACCOUNT, limits: { events: 100, bytes: 262144, eventBytes: 4096, hourlyBatches: w.hourlyBatches } } }
    else if (p.operation === 'submit') {
      w.submitTimes.push(Date.now())
      if (w.rateLimited.has(w.submitTimes.length)) body = { error: { code: 'eoz-rate-limit', info: 'slow down' } }
      else {
        const batch = JSON.parse(p.batch) as { batchId: string; events: { id: string }[] }
        const ids = batch.events.map((e) => e.id)
        body = { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, accepted: ids, duplicates: [], conflicts: [], rejected: [] } }
      }
    }
    const res = new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    // A submit's answer takes a while to come back, as the real wiki's does: pacing from the answer
    // instead of from the send is then visible in the gaps.
    if (p.operation !== 'submit') return Promise.resolve(res)
    return new Promise((r) => setTimeout(() => r(res), SUBMIT_LATENCY_MS))
  }
}

const rows = Array.from({ length: 5000 }, (_, i) => ({ ts: T0 - (i + 1) * 60_000, item: `Item ${String(i)}`, source: 'a rat', zone: 'Befallen' }))
const events = obsEvents(rows, { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: T0 })

const turn = (): Promise<void> => new Promise((r) => setImmediate(r))

/** Run the loop for `ms` of fake time, 100 ms at a time, letting the promises settle between. */
async function run(w: Wiki, ms: number): Promise<void> {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 })
  resetWikiUsage()
  const state = { ...defaultState(), enabled: true, username: 'Kaltinril@companion', passwordEnc: 'x' }
  const deps: DrainDeps = {
    state,
    save: () => undefined,
    client: createObsClient({ fetch: fakeWiki(w) }),
    events: () => events,
    credentials: () => Promise.resolve({ username: 'Kaltinril@companion', password: 'pw' }),
    clientVersion: 'everquest-companion/0.1.0-test',
    now: Date.now,
    cache: newStatusCache()
  }
  // The service reads the loot before it steps: a moment that used to make every step late.
  const step = async (): Promise<void> => {
    await new Promise<void>((r) => setTimeout(r, 300))
    await drainOnce(deps)
  }
  const loop = startDrainLoop(step, () => state, Date.now)
  loop.kick(0)
  for (let t = 0; t < ms; t += 100) {
    mock.timers.tick(100)
    for (let i = 0; i < 8; i++) await turn()
  }
  loop.stop()
}

const gaps = (times: number[]): number[] => times.slice(1).map((t, i) => t - times[i])

afterEach(() => mock.timers.reset())

test('the spacing is one hour over the announced hourly batches, never under 30 s', () => {
  assert.equal(batchSpacingMs({ hourlyBatches: 120 }), 30_000)
  assert.equal(batchSpacingMs({ hourlyBatches: 60 }), 60_000)
  assert.equal(batchSpacingMs({ hourlyBatches: 7 }), Math.ceil(3_600_000 / 7))
  assert.equal(batchSpacingMs({ hourlyBatches: 240 }), 30_000, 'a looser limit does not speed it past 30 s')
  assert.equal(batchSpacingMs(null), 30_000)
})

test('ONE BATCH EVERY 30 S, not every minute: 120 an hour, the wiki\'s announced limit', async () => {
  const w: Wiki = { hourlyBatches: 120, rateLimited: new Set(), submitTimes: [] }
  await run(w, 5 * 60_000)
  const g = gaps(w.submitTimes)
  assert.ok(w.submitTimes.length >= 9, `${String(w.submitTimes.length)} batches in 5 minutes`)
  for (const gap of g) assert.ok(gap >= 30_000 && gap < 31_000, `gap ${String(gap)} ms`)
  // At this pace an hour holds no more than the limit.
  assert.ok(Math.min(...g) * 120 >= 3_600_000)
})

test('a wiki announcing 60 batches an hour gets one a minute', async () => {
  const w: Wiki = { hourlyBatches: 60, rateLimited: new Set(), submitTimes: [] }
  await run(w, 5 * 60_000)
  assert.ok(w.submitTimes.length >= 4 && w.submitTimes.length <= 5, `${String(w.submitTimes.length)} batches`)
  for (const gap of gaps(w.submitTimes)) assert.ok(gap >= 60_000 && gap < 61_000, `gap ${String(gap)} ms`)
})

test('a rate-limit still backs off a minute, then the 30 s pace resumes', async () => {
  const w: Wiki = { hourlyBatches: 120, rateLimited: new Set([2]), submitTimes: [] }
  await run(w, 4 * 60_000)
  const g = gaps(w.submitTimes)
  assert.ok(g[0] >= 30_000 && g[0] < 31_000, `before: ${String(g[0])}`)
  assert.ok(g[1] >= 60_000 && g[1] < 65_000, `the backoff: ${String(g[1])}`)
  for (const gap of g.slice(2)) assert.ok(gap >= 30_000 && gap < 31_000, `after: ${String(gap)}`)
})

test('an idle step is skipped only while its key holds, and never past the re-read', () => {
  assert.equal(stillIdle(null, 'k', T0), false, 'no idle step yet: read')
  const mark = { key: 'k', at: T0 }
  assert.equal(stillIdle(mark, 'k', T0 + 30_000), true, 'nothing moved: skip')
  assert.equal(stillIdle(mark, 'k2', T0 + 30_000), false, 'a cursor moved or something was booked: read')
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS - 1), true)
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS), false, 'due a re-read however still the cursors are')
})
