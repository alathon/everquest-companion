// The drain's pace on a fake clock (src/main/dropObs/drain.ts `startDrainLoop`, `batchSpacingMs`,
// `allowanceAt`, `sendMsLeft`; requirements/drop-db-submit.md, the 2026-11-28 and 2026-12-05 rows).
// Since the 2026-12-05 trickle row a backlog goes as a steady trickle, one batch every 30 s (an hour
// over the wiki's `hourlyBatches`, never closer than 30 s), never more than `hourlyBatches` in any
// rolling hour, the hour's batches kept across a restart. The owner: "I was fine with us trickling
// them in. I don't want to overwhelm his API, so as long as we are following rules sure but we
// shouldn't burst a bagillion messages in a short time span and overload him". The wiki counts an
// account's new batches over a rolling hour (`ObservationRepository::store`, read as data at
// Maergoth/EQLWiki 7abf2b63), so these tests check what the wiki checks (never more than
// `hourlyBatches` submits in any hour, never two requests less than a second apart) and what the
// owner asked (never two batches less than 30 s apart). The loop runs on node:test's fake timers
// against a scripted wiki (no network), with a step that takes a moment to read the loot first, the
// way the service's does.

import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createObsClient, type FetchLike } from '../src/main/dropObs/client'
import {
  BATCH_SPACING_MS,
  IDLE_RECHECK_MS,
  STEP_OVERHEAD_MS,
  WINDOW_SLACK_MS,
  allowanceAt,
  batchSpacingMs,
  drainOnce,
  hourlyOf,
  newStatusCache,
  sendMsLeft,
  startDrainLoop,
  stillIdle,
  type DrainDeps
} from '../src/main/dropObs/drain'
import { obsEvents } from '../src/main/dropObs/events'
import { defaultState, type BatchStamp, type ObsState } from '../src/main/dropObs/state'
import { resetWikiUsage } from '../src/main/wikiUsage'
import { ACCOUNT, jsonResponse, paramsOf, signInAnswer } from './dropObsWikiFixture.mts'

const T0 = Date.parse('2026-12-05T12:00:00.000Z')
const HOUR = 3_600_000
const MIN = 60_000

interface Wiki {
  hourlyBatches: number
  /** How long a submit's answer takes. */
  latencyMs: number
  /** Submits (1-based) the wiki answers with a rate-limit. */
  rateLimited: Set<number>
  /** Received times of batches stored before the test (a restart's earlier session). */
  earlier: number[]
  submitTimes: number[]
  requestTimes: number[]
}

const wiki = (over: Partial<Wiki> = {}): Wiki => ({ hourlyBatches: 120, latencyMs: 400, rateLimited: new Set(), earlier: [], submitTimes: [], requestTimes: [], ...over })

function fakeWiki(w: Wiki): FetchLike {
  return (url, init) => {
    const p = paramsOf(url, init)
    w.requestTimes.push(Date.now())
    let body = signInAnswer(p, w.hourlyBatches)
    if (p.operation === 'submit') {
      w.submitTimes.push(Date.now())
      // The wiki's own rule: no more than hourlyBatches new batches in the last hour.
      const inHour = [...w.earlier, ...w.submitTimes.slice(0, -1)].filter((t) => t > Date.now() - HOUR).length
      if (w.rateLimited.has(w.submitTimes.length) || inHour >= w.hourlyBatches) body = { error: { code: 'eoz-rate-limit', info: 'slow down' } }
      else {
        const batch = JSON.parse(p.batch) as { batchId: string; events: { id: string }[] }
        const ids = batch.events.map((e) => e.id)
        body = { eozobservations: { schemaVersion: 1, batchId: batch.batchId, account: ACCOUNT, accepted: ids, duplicates: [], conflicts: [], rejected: [] } }
      }
    }
    const res = jsonResponse(body ?? {})
    if (p.operation !== 'submit') return Promise.resolve(res)
    return new Promise((r) => setTimeout(() => r(res), w.latencyMs))
  }
}

const rows = Array.from({ length: 30_000 }, (_, i) => ({ ts: T0 - (i + 1) * 60_000, item: `Item ${String(i)}`, source: 'a rat', zone: 'Befallen' }))
const events = obsEvents(rows, { server: 'freeport', character: 'Primitive', players: new Set<string>(), now: T0 })

const turn = (): Promise<void> => new Promise((r) => setImmediate(r))

const signedIn = (): ObsState => ({ ...defaultState(), enabled: true, username: 'K@c', passwordEnc: 'x' })

/** Fake time in phases: each runs until `until` ms after the start, `step` ms at a time, the promises
 *  settling between steps. A fake timer fires at the END of the tick it falls in, so a coarse step
 *  only ever makes a gap longer, never shorter. */
async function run(w: Wiki, phases: { until: number; step: number }[], state: ObsState = signedIn()): Promise<ObsState> {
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

/** The wiki's checks: at most `hourly` batches in any hour (those of an earlier session included), no
 *  two requests under a second apart. The owner's: no two batches under 30 s apart. */
function withinContract(w: Wiki, hourly: number, spacing = BATCH_SPACING_MS): void {
  const all = [...w.earlier, ...w.submitTimes]
  for (let i = 0; i + hourly < all.length; i++) assert.ok(all[i + hourly] - all[i] >= HOUR, `batches ${String(i + 1)} and ${String(i + hourly + 1)} are less than an hour apart`)
  for (const gap of gaps(w.requestTimes)) assert.ok(gap >= 1000, `two requests ${String(gap)} ms apart`)
  for (const gap of gaps(w.submitTimes)) assert.ok(gap >= spacing, `two batches ${String(gap)} ms apart`)
}

afterEach(() => mock.timers.reset())

test('A BACKLOG TRICKLES (owner, 2026-12-05): one batch every 30 s, evenly, never two under 30 s apart, never back to back', async () => {
  const w = wiki()
  const state = await run(w, [{ until: 10 * MIN, step: 100 }])
  assert.ok(w.submitTimes.length >= 19 && w.submitTimes.length <= 21, `${String(w.submitTimes.length)} batches in ten minutes`)
  // 30 s from the last submit going out, plus the timer's slack and the step's loot read.
  for (const gap of gaps(w.submitTimes)) assert.ok(gap >= 30_000 && gap < 30_400, `gap ${String(gap)} ms`)
  withinContract(w, 120)
  assert.equal(state.failures, 0, 'the wiki never had to say slow down')
  assert.equal(state.lastError, null)
  assert.equal(state.lastSubmitAt, w.submitTimes.at(-1), 'the last submit, as it went out')
})

test('TWO HOURS OF TRICKLE: never more than 120 batches in any rolling hour, about 119 an hour, the wiki never says slow down', async () => {
  const w = wiki()
  const state = await run(w, [{ until: 2 * HOUR + MIN, step: 250 }])
  withinContract(w, 120)
  const firstHour = w.submitTimes.filter((t) => t < T0 + HOUR).length
  assert.ok(firstHour >= 117 && firstHour <= 120, `${String(firstHour)} batches in the first hour`)
  assert.ok(w.submitTimes.length >= 234, `${String(w.submitTimes.length)} batches in two hours`)
  assert.equal(state.failures, 0)
  assert.ok(state.recentBatches.length <= 120, 'the saved hour never holds more than the allowance')
})

test('a wiki announcing 60 batches an hour gets one a minute; one announcing 240 still gets one per 30 s at most', async () => {
  const slow = wiki({ hourlyBatches: 60 })
  await run(slow, [{ until: 10 * MIN, step: 100 }])
  assert.ok(slow.submitTimes.length >= 9 && slow.submitTimes.length <= 11)
  for (const gap of gaps(slow.submitTimes)) assert.ok(gap >= 60_000 && gap < 60_400, `gap ${String(gap)} ms`)
  withinContract(slow, 60, 60_000)
  mock.timers.reset()
  const fast = wiki({ hourlyBatches: 240 })
  await run(fast, [{ until: 5 * MIN, step: 100 }])
  for (const gap of gaps(fast.submitTimes)) assert.ok(gap >= 30_000 && gap < 30_400, `gap ${String(gap)} ms`)
  assert.equal(batchSpacingMs(60), 60_000)
  assert.equal(batchSpacingMs(240), 30_000, 'never narrower than 30 s')
  assert.equal(batchSpacingMs(7), Math.ceil(HOUR / 7))
  assert.equal(batchSpacingMs(hourlyOf(null)), 30_000, 'no status yet: the default 120, 30 s')
})

test('a rate-limit backs off a minute, then the trickle resumes at 30 s', async () => {
  const w = wiki({ rateLimited: new Set([3]) })
  await run(w, [{ until: 5 * MIN, step: 100 }])
  const g = gaps(w.submitTimes)
  assert.ok(g[0] >= 30_000 && g[0] < 30_400 && g[1] >= 30_000 && g[1] < 30_400, `before: ${String(g[0])}, ${String(g[1])}`)
  // The minute runs from the refusal's answer (the 400 ms it took); then the timer's slack, the read,
  // and the status asked again (a failure drops it) a second before the submit.
  assert.ok(g[2] >= 60_000 && g[2] < 62_000, `the backoff: ${String(g[2])}`)
  for (const gap of g.slice(3)) assert.ok(gap >= 30_000 && gap < 30_400, `after: ${String(gap)}`)
})

test('A SLOW ANSWER waits only what is left of the 30 s, never a full extra 30 s (an answer of 2.5 s, and one of 29.5 s)', async () => {
  for (const latencyMs of [2500, 29_500]) {
    mock.timers.reset()
    const w = wiki({ latencyMs })
    await run(w, [{ until: 5 * MIN, step: 100 }])
    assert.ok(w.submitTimes.length >= 9, `${String(w.submitTimes.length)} batches in five minutes with ${String(latencyMs)} ms answers`)
    for (const gap of gaps(w.submitTimes)) assert.ok(gap >= 30_000 && gap < 30_400, `gap ${String(gap)} ms with ${String(latencyMs)} ms answers`)
  }
})

/** `n` stamps from `from`, `every` ms apart: what an earlier session saved. */
const stamps = (n: number, from: number, every: number): BatchStamp[] => Array.from({ length: n }, (_, i) => ({ id: `eqcb-${String(i).padStart(8, '0')}`, at: from + i * every }))

test('A RESTART DOES NOT SPEND THE HOUR TWICE: a saved full hour sends nothing until its oldest leaves, then trickles at 30 s, not as fast as the old stamps leave', async () => {
  const state = signedIn()
  // 120 batches booked 5 s apart in the 10 minutes before the restart (faster than the trickle: a
  // hand-made worst case), the stamps and the last submit saved in the state.
  state.recentBatches = stamps(120, T0 - 10 * MIN, 5000)
  state.lastSubmitAt = state.recentBatches[119].at - 400
  const w = wiki({ earlier: state.recentBatches.map((b) => b.at - 400) })
  await run(
    w,
    [
      { until: 49 * MIN, step: 5000 },
      { until: 62 * MIN, step: 100 }
    ],
    state
  )
  const oldestLeaves = T0 - 10 * MIN + HOUR + WINDOW_SLACK_MS
  assert.ok(w.submitTimes.length >= 20, 'it goes once the hour frees')
  assert.ok(w.submitTimes[0] >= oldestLeaves, `the first submit ${String((oldestLeaves - w.submitTimes[0]) / 1000)} s early`)
  assert.ok(w.submitTimes[0] < oldestLeaves + 1500)
  for (const gap of gaps(w.submitTimes)) assert.ok(gap >= 30_000 && gap < 30_400, `gap after the restart ${String(gap)} ms`)
  withinContract(w, 120)
  assert.equal(state.failures, 0, 'the wiki never had to say slow down')
})

test('A RESTART (or a Sign in again, which clears the retry time) within 30 s of the last batch waits the rest of the 30 s', async () => {
  const state = signedIn()
  state.lastSubmitAt = T0 - 10_000
  state.recentBatches = [{ id: 'eqcb-just-before', at: T0 - 9600 }]
  state.nextAttemptAt = 0
  const w = wiki({ earlier: [T0 - 10_000] })
  await run(w, [{ until: 3 * MIN, step: 100 }], state)
  assert.ok(w.submitTimes[0] >= T0 + 20_000, `the first batch ${String(w.submitTimes[0] - T0)} ms after the restart`)
  assert.ok(w.submitTimes[0] < T0 + 21_500)
  withinContract(w, 120)
})

test('the hourly allowance: the announced hourlyBatches, else the wiki default of 120; room now, or when enough leave the hour', () => {
  assert.equal(hourlyOf({ hourlyBatches: 60 }), 60)
  assert.equal(hourlyOf({ hourlyBatches: 0 }), 120)
  assert.equal(hourlyOf(null), 120)
  assert.equal(hourlyOf({ hourlyBatches: 0.5 }), 1, 'never 0: the wiki itself counts at least 1')
  const s = (n: number, from: number, every: number): BatchStamp[] => Array.from({ length: n }, (_, i) => ({ id: `b${String(i)}`, at: from + i * every }))
  assert.equal(allowanceAt([], 120, T0), T0)
  assert.equal(allowanceAt(s(119, T0 - 30 * MIN, 1000), 120, T0), T0, 'one more fits')
  const full = s(120, T0 - 30 * MIN, 1000)
  assert.equal(allowanceAt(full, 120, T0), T0 - 30 * MIN + HOUR + WINDOW_SLACK_MS, 'the oldest must leave first')
  assert.equal(allowanceAt(full, 60, T0), T0 - 30 * MIN + 60_000 + HOUR + WINDOW_SLACK_MS, 'a lower allowance: 61 must leave')
  assert.equal(allowanceAt(s(120, T0 - 2 * HOUR, 1000), 120, T0), T0, 'stamps older than the hour do not count')
})

test("TIME LEFT at the trickle: 30 s a batch and the step's moment; the owner's 66,812-report backlog in about 5 hours 40 minutes", () => {
  const per = BATCH_SPACING_MS + STEP_OVERHEAD_MS
  assert.equal(sendMsLeft(0, [], 120, T0), 0)
  assert.equal(sendMsLeft(1, [], 120, T0), 0)
  assert.equal(sendMsLeft(50, [], 120, T0), 49 * per, '5,000 reports: about 25 minutes')
  // 669 batches, one every 30.5 s: 120 an hour never binds.
  const backlog = sendMsLeft(669, [], 120, T0)
  assert.equal(backlog, 668 * per)
  assert.ok(backlog > 5.6 * HOUR && backlog < 5.7 * HOUR)
  assert.equal(sendMsLeft(3, [], 60, T0), 2 * (60_000 + STEP_OVERHEAD_MS), 'a wiki announcing 60 an hour: a minute a batch')
  // An hour already full: the first waits for the oldest to leave, the rest trickle.
  const full = stamps(120, T0 - 20 * MIN, 1000)
  assert.equal(sendMsLeft(1, full, 120, T0), 40 * MIN + WINDOW_SLACK_MS)
  assert.equal(sendMsLeft(2, full, 120, T0), 40 * MIN + WINDOW_SLACK_MS + per)
})

test('an idle step is skipped only while its key holds, and never past the re-read', () => {
  assert.equal(stillIdle(null, 'k', T0), false, 'no idle step yet: read')
  const mark = { key: 'k', at: T0 }
  assert.equal(stillIdle(mark, 'k', T0 + 30_000), true, 'nothing moved: skip')
  assert.equal(stillIdle(mark, 'k2', T0 + 30_000), false, 'a cursor moved or something was booked: read')
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS - 1), true)
  assert.equal(stillIdle(mark, 'k', T0 + IDLE_RECHECK_MS), false, 'due a re-read however still the cursors are')
})
