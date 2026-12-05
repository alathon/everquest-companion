// The drain's pace on a fake clock (src/main/dropObs/drain.ts `startDrainLoop`, `allowanceAt`,
// `sendMsLeft`; requirements/drop-db-submit.md, 2026-11-28 and 2026-12-05 rows). Since 2026-12-05 a
// backlog goes as fast as the receipts come back, a second apart at most, until the wiki's hour
// holds `hourlyBatches` batches; the next then waits until the oldest leaves the hour. The wiki
// counts an account's new batches over a rolling hour (`ObservationRepository::store`, read as data
// at Maergoth/EQLWiki 7abf2b63), so these tests check what the wiki checks: never more than
// `hourlyBatches` submits in any hour, and never two requests less than a second apart. The loop runs
// on node:test's fake timers against a scripted wiki (no network), with a step that takes a moment
// to read the loot first, the way the service's does.

import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createObsClient, type FetchLike } from '../src/main/dropObs/client'
import {
  IDLE_RECHECK_MS,
  WINDOW_SLACK_MS,
  allowanceAt,
  drainOnce,
  hourlyOf,
  newStatusCache,
  sendMsLeft,
  startDrainLoop,
  stillIdle,
  type DrainDeps
} from '../src/main/dropObs/drain'
import { obsEvents } from '../src/main/dropObs/events'
import { defaultState, type ObsState } from '../src/main/dropObs/state'
import { resetWikiUsage } from '../src/main/wikiUsage'

const T0 = Date.parse('2026-12-05T12:00:00.000Z')
const HOUR = 3_600_000
const ACCOUNT = { id: 42, name: 'Kaltinril' }

interface Wiki {
  hourlyBatches: number
  /** How long a submit's answer takes. */
  latencyMs: number
  /** Submits (1-based) the wiki answers with a rate-limit. */
  rateLimited: Set<number>
  submitTimes: number[]
  requestTimes: number[]
}

const wiki = (over: Partial<Wiki> = {}): Wiki => ({ hourlyBatches: 120, latencyMs: 400, rateLimited: new Set(), submitTimes: [], requestTimes: [], ...over })

function fakeWiki(w: Wiki): FetchLike {
  return (url, init) => {
    const p = Object.fromEntries(new URLSearchParams(init.method === 'GET' ? url.split('?')[1] : init.body))
    w.requestTimes.push(Date.now())
    let body: unknown = {}
    if (p.meta === 'tokens') body = { query: { tokens: { logintoken: 'LT', csrftoken: 'CSRF' } } }
    else if (p.action === 'login') body = { login: { result: 'Success', lgusername: 'Kaltinril' } }
    else if (p.meta === 'userinfo') body = { query: { userinfo: { id: 42, name: 'Kaltinril', rights: [] } } }
    else if (p.operation === 'status')
      body = { eozobservations: { schemaVersion: 1, enabled: true, available: true, account: ACCOUNT, limits: { events: 100, bytes: 262144, eventBytes: 4096, hourlyBatches: w.hourlyBatches } } }
    else if (p.operation === 'submit') {
      w.submitTimes.push(Date.now())
      // The wiki's own rule: no more than hourlyBatches new batches in the last hour.
      const inHour = w.submitTimes.slice(0, -1).filter((t) => t > Date.now() - HOUR).length
      if (w.rateLimited.has(w.submitTimes.length) || inHour >= w.hourlyBatches) body = { error: { code: 'eoz-rate-limit', info: 'slow down' } }
      else {
        const batch = JSON.parse(p.batch) as { batchId: string; events: { id: string }[] }
        const ids = batch.events.map((e) => e.id)
        body = { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, accepted: ids, duplicates: [], conflicts: [], rejected: [] } }
      }
    }
    const res = new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    if (p.operation !== 'submit') return Promise.resolve(res)
    return new Promise((r) => setTimeout(() => r(res), w.latencyMs))
  }
}

const rows = Array.from({ length: 15_000 }, (_, i) => ({ ts: T0 - (i + 1) * 60_000, item: `Item ${String(i)}`, source: 'a rat', zone: 'Befallen' }))
const events = obsEvents(rows, { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: T0 })

const turn = (): Promise<void> => new Promise((r) => setImmediate(r))

/** Fake time in phases: each runs until `until` ms after the start, `step` ms at a time, the promises
 *  settling between steps (fine steps while batches go, coarse ones while the hour is full). */
async function run(w: Wiki, phases: { until: number; step: number }[], state: ObsState = { ...defaultState(), enabled: true, username: 'K@c', passwordEnc: 'x' }): Promise<ObsState> {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 })
  resetWikiUsage()
  const deps: DrainDeps = {
    state,
    save: () => undefined,
    client: createObsClient({ fetch: fakeWiki(w) }),
    events: () => events,
    credentials: () => Promise.resolve({ username: 'K@c', password: 'pw' }),
    clientVersion: 'everquest-companion/0.1.0-test',
    now: Date.now,
    cache: newStatusCache()
  }
  // The service reads the loot before it steps.
  const step = async (): Promise<void> => {
    await new Promise<void>((r) => setTimeout(r, 100))
    await drainOnce(deps)
  }
  const loop = startDrainLoop(step, () => state, Date.now)
  loop.kick(0)
  let t = 0
  for (const phase of phases) {
    for (; t < phase.until; t += phase.step) {
      mock.timers.tick(phase.step)
      for (let i = 0; i < 8; i++) await turn()
    }
  }
  loop.stop()
  return state
}

const gaps = (times: number[]): number[] => times.slice(1).map((t, i) => t - times[i])

/** The wiki's checks: at most `hourly` submits in any hour, no two requests under a second apart. */
function withinContract(w: Wiki, hourly: number): void {
  for (let i = 0; i + hourly < w.submitTimes.length; i++)
    assert.ok(w.submitTimes[i + hourly] - w.submitTimes[i] >= HOUR, `submits ${String(i + 1)} and ${String(i + hourly + 1)} are less than an hour apart`)
  for (const gap of gaps(w.requestTimes)) assert.ok(gap >= 1000, `two requests ${String(gap)} ms apart`)
}

afterEach(() => mock.timers.reset())

const MIN = 60_000

test('A BACKLOG GOES IN A BURST: 120 batches back to back, a second or so apart, then the 121st when the first leaves the hour', async () => {
  const w = wiki()
  const state = await run(w, [
    { until: 8 * MIN, step: 100 },
    { until: 58 * MIN, step: 5000 },
    { until: 66 * MIN, step: 100 }
  ])
  assert.ok(w.submitTimes.length > 120, `${String(w.submitTimes.length)} batches`)
  const burst = gaps(w.submitTimes.slice(0, 120))
  for (const gap of burst) assert.ok(gap >= 1000 && gap < 2000, `burst gap ${String(gap)} ms`)
  assert.ok(w.submitTimes[119] - T0 < 4 * MIN, '12,000 reports in under four minutes, not an hour')
  // The 121st waits for the first batch's stamp (its answer) to leave the hour, and not much longer.
  const firstLeaves = w.submitTimes[0] + w.latencyMs + HOUR + WINDOW_SLACK_MS
  assert.ok(w.submitTimes[120] >= firstLeaves, 'never before the first leaves the hour')
  // Late by the timer's slack, the loot read and the status re-check (its 15 minutes lapsed during
  // the wait) with the second the client keeps between two requests.
  assert.ok(w.submitTimes[120] < firstLeaves + 1500, `the 121st ${String(w.submitTimes[120] - firstLeaves)} ms late`)
  // ...and the second hour goes at the first hour's rhythm, one as each leaves.
  for (const gap of gaps(w.submitTimes.slice(120))) assert.ok(gap >= 1000 && gap < 2000, `second-hour gap ${String(gap)} ms`)
  withinContract(w, 120)
  assert.equal(state.failures, 0, 'the wiki never had to say slow down')
  assert.equal(state.lastError, null)
})

test('a wiki announcing 60 batches an hour gets 60 in a burst, then waits for the hour', async () => {
  const w = wiki({ hourlyBatches: 60 })
  const state = await run(w, [
    { until: 4 * MIN, step: 100 },
    { until: 59 * MIN, step: 5000 },
    { until: 62 * MIN, step: 100 }
  ])
  assert.ok(w.submitTimes.length > 60)
  assert.ok(w.submitTimes[59] - T0 < 2 * MIN)
  assert.ok(w.submitTimes[60] - w.submitTimes[0] >= HOUR)
  withinContract(w, 60)
  assert.equal(state.failures, 0)
})

test('a rate-limit still backs off a minute, then the burst resumes', async () => {
  const w = wiki({ rateLimited: new Set([3]) })
  await run(w, [{ until: 3 * MIN, step: 100 }])
  const g = gaps(w.submitTimes)
  assert.ok(g[0] < 2000 && g[1] < 2000, `before: ${String(g[0])}, ${String(g[1])}`)
  assert.ok(g[2] >= 60_000 && g[2] < 62_000, `the backoff: ${String(g[2])}`)
  for (const gap of g.slice(3)) assert.ok(gap >= 1000 && gap < 2000, `after: ${String(gap)}`)
})

test('A SLOW ANSWER (over a second) does not drop the burst to the 30 s idle poll', async () => {
  const w = wiki({ latencyMs: 2500 })
  await run(w, [{ until: 2 * MIN, step: 100 }])
  assert.ok(w.submitTimes.length >= 30, `${String(w.submitTimes.length)} batches in two minutes`)
  for (const gap of gaps(w.submitTimes)) assert.ok(gap >= 2500 && gap < 3500, `gap ${String(gap)} ms`)
})

test('A RESTART DOES NOT SPEND THE HOUR TWICE: a state whose hour is full sends nothing until its oldest batch leaves', async () => {
  const state: ObsState = { ...defaultState(), enabled: true, username: 'K@c', passwordEnc: 'x' }
  // 120 batches booked in the 10 minutes before the restart (the stamps are saved in the state).
  state.recentBatches = Array.from({ length: 120 }, (_, i) => ({ id: `eqcb-${String(i).padStart(8, '0')}`, at: T0 - 10 * MIN + i * 5000 }))
  const w = wiki()
  await run(
    w,
    [
      { until: 49 * MIN, step: 5000 },
      { until: 52 * MIN, step: 100 }
    ],
    state
  )
  const oldestLeaves = T0 - 10 * MIN + HOUR + WINDOW_SLACK_MS
  assert.ok(w.submitTimes.length > 0, 'it goes once the hour frees')
  assert.ok(w.submitTimes[0] >= oldestLeaves, `the first submit ${String((oldestLeaves - w.submitTimes[0]) / 1000)} s early`)
  assert.ok(w.submitTimes[0] < oldestLeaves + 1500)
})

test('the hourly allowance: the announced hourlyBatches, else the wiki default of 120; room now, or when enough leave the hour', () => {
  assert.equal(hourlyOf({ hourlyBatches: 60 }), 60)
  assert.equal(hourlyOf({ hourlyBatches: 0 }), 120)
  assert.equal(hourlyOf(null), 120)
  assert.equal(hourlyOf({ hourlyBatches: 0.5 }), 1, 'never 0: the wiki itself counts at least 1')
  const stamps = (n: number, from: number, every: number): { id: string; at: number }[] => Array.from({ length: n }, (_, i) => ({ id: `b${String(i)}`, at: from + i * every }))
  assert.equal(allowanceAt([], 120, T0), T0)
  assert.equal(allowanceAt(stamps(119, T0 - 30 * MIN, 1000), 120, T0), T0, 'one more fits')
  const full = stamps(120, T0 - 30 * MIN, 1000)
  assert.equal(allowanceAt(full, 120, T0), T0 - 30 * MIN + HOUR + WINDOW_SLACK_MS, 'the oldest must leave first')
  assert.equal(allowanceAt(full, 60, T0), T0 - 30 * MIN + 60_000 + HOUR + WINDOW_SLACK_MS, 'a lower allowance: 61 must leave')
  assert.equal(allowanceAt(stamps(120, T0 - 2 * HOUR, 1000), 120, T0), T0, 'stamps older than the hour do not count')
})

test('TIME LEFT at the new pace: a burst, then an hour per 120 batches; the owner\'s 66,812-report backlog in about 5 hours, not 5.7', () => {
  assert.equal(sendMsLeft(0, [], 120, T0), 0)
  assert.equal(sendMsLeft(1, [], 120, T0), 0)
  assert.equal(sendMsLeft(50, [], 120, T0), 49 * 2000, '5,000 reports: under two minutes')
  // 669 batches: five full hours (each 3,600 s plus the 2 s slack), then 69 more in a burst.
  const backlog = sendMsLeft(669, [], 120, T0)
  assert.equal(backlog, 5 * (HOUR + WINDOW_SLACK_MS) + 68 * 2000)
  assert.ok(backlog < 5.1 * HOUR)
  assert.ok(669 * 30_000 > 5.5 * HOUR, 'the old pace: one batch every 30 s')
  // An hour already full: the first waits for the oldest to leave.
  const full = Array.from({ length: 120 }, (_, i) => ({ id: `b${String(i)}`, at: T0 - 20 * MIN + i * 1000 }))
  assert.equal(sendMsLeft(1, full, 120, T0), 40 * MIN + WINDOW_SLACK_MS)
})

test('an idle step is skipped only while its key holds, and never past the re-read', () => {
  assert.equal(stillIdle(null, 'k', T0), false, 'no idle step yet: read')
  const mark = { key: 'k', at: T0 }
  assert.equal(stillIdle(mark, 'k', T0 + 30_000), true, 'nothing moved: skip')
  assert.equal(stillIdle(mark, 'k2', T0 + 30_000), false, 'a cursor moved or something was booked: read')
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS - 1), true)
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS), false, 'due a re-read however still the cursors are')
})
