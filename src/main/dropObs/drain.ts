// dropObs/drain.ts — one step of the background drain: sign in when needed, check the wiki's status,
// send ONE batch (the one in flight, exactly as it was, or the next newest-first batch), and book the
// receipt. Electron-free; the client, the events and the save are handed in, so the tests drive it
// with a stubbed fetch and an in-memory state.
//
// PACING (the requirements file): one batch per step, and one batch every 30 s: the wiki allows 120
// batches an hour, and when its status announces a lower `hourlyBatches` the spacing widens to match
// (`batchSpacingMs`); it never narrows below 30 s. The next attempt is due 30 s after the submit WENT
// OUT (the client's `lastRequestAt`), and the caller's timer waits for that moment
// (`startDrainLoop`). Until 2026-11-28 it was due 30 s after the answer CAME BACK while the caller
// stepped on a fixed 30 s interval, so every step landed a few ms early, found nothing due and
// waited a whole interval more: one batch a minute, half the rate (seen in the installed app's
// wiki-requests.jsonl). After a rate-limit, capacity or network failure the next attempt
// waits 1, 2, 4 ... minutes, capped at an hour (or the server's Retry-After, when longer). A refusal
// that only the player can fix (not signed in, no confirmed email, blocked, no permission, the wiki's
// storage turned off) stops sending and says why, until the player presses Sign in again.
//
// THE RECEIPT (the spec): every ID sent appears exactly once across accepted, duplicates, conflicts
// and rejected, for the same batch and account; otherwise nothing is booked and the batch is retried
// as it was. Only accepted and duplicates count as delivered; conflicts and rejections are kept with
// their codes. A batch refused whole (`eoz-invalid-batch`, `eoz-batch-conflict`) is kept whole.

import { nextBatch, type ObsEvent, type ObservationBatch } from './events'
import { WikiRefusal, WikiUncertain, type Account, type ObsClient, type ObsLimits, type StatusReply, type SubmitReply } from './client'
import type { KeptEvent, ObsState } from './state'

/** At most one batch this often: 120 an hour, the wiki's limit for one account. */
export const BATCH_SPACING_MS = 30_000
const HOUR_MS = 60 * 60_000
/** The drain's timer fires this long after a batch is due, never before: a timer a hair early would
 *  find nothing due and wait a whole poll. */
export const TIMER_SLACK_MS = 50
const BACKOFF_BASE_MS = 60_000
const BACKOFF_CAP_MS = 60 * 60_000
/** A status answer is trusted this long before it is asked again. */
const STATUS_TTL_MS = 15 * 60_000

/** Refusals that stop sending until the player fixes them. */
const STOP_CODES: Record<string, string> = {
  'eoz-login': 'The wiki did not sign you in. Check the Bot password and press Sign in again.',
  'eoz-email': 'Your wiki account needs a confirmed email address before it can send loot.',
  'eoz-blocked': 'Your wiki account is blocked.',
  permissiondenied: 'This Bot password is missing the grant. On the wiki\'s Bot passwords page, tick "Submit attributed gameplay observations", save, and press Sign in again.',
  'eoz-disabled': 'The wiki is not taking loot reports right now. Press Sign in again later to check.',
  'eqc-login-failed': 'Sign-in failed. Check the Bot password user name and password.',
  'eqc-no-password': 'No Bot password is saved.',
  // The spec: an assertion failure stops the pending operation; the player signs in again.
  assertuserfailed: 'The wiki signed this session out. Press Sign in again.',
  assertnameduserfailed: 'The wiki session belongs to another account. Press Sign in again.'
}

/** Codes that refuse the whole batch: its events are kept for review, not retried. */
const BATCH_REFUSALS = new Set(['eoz-invalid-batch', 'eoz-batch-conflict'])

export interface DrainDeps {
  state: ObsState
  save: () => void
  client: ObsClient
  /** Every sendable event, newest first; null when the loot cannot be read right now. */
  events: () => ObsEvent[] | null
  /** The saved Bot password, decrypted; null when none. */
  credentials: () => Promise<{ username: string; password: string } | null>
  clientVersion: string
  now: () => number
  /** The last status answer and when it came; owned by the caller, kept across steps. */
  cache: StatusCache
}

export interface StatusCache {
  at: number
  status: StatusReply | null
}

export const newStatusCache = (): StatusCache => ({ at: -Infinity, status: null })

export type DrainOutcome = 'off' | 'stopped' | 'waiting' | 'no-data' | 'idle' | 'sent' | 'kept' | 'retry'

/** The IDs already booked one way or the other. */
export function bookedIds(state: ObsState): Set<string> {
  return new Set([...state.delivered, ...Object.keys(state.kept)])
}

/** The events not yet booked. */
export function readyEvents(state: ObsState, events: readonly ObsEvent[]): ObsEvent[] {
  const booked = bookedIds(state)
  const inFlight = new Set(state.inFlight?.events.map((e) => e.id) ?? [])
  return events.filter((e) => !booked.has(e.id) && !inFlight.has(e.id))
}

/** The spacing between two batches: 30 s, or wider when the wiki announces fewer than 120 an hour. */
export function batchSpacingMs(limits: Pick<ObsLimits, 'hourlyBatches'> | null | undefined): number {
  const hourly = limits?.hourlyBatches ?? 0
  return hourly > 0 ? Math.max(BATCH_SPACING_MS, Math.ceil(HOUR_MS / hourly)) : BATCH_SPACING_MS
}

/** The pacing gate after a submit: one spacing after it went out. */
const pacedFrom = (d: DrainDeps, spacing: number): number => {
  const sentAt = d.client.lastRequestAt()
  return (Number.isFinite(sentAt) ? sentAt : d.now()) + spacing
}

export function backoffMs(failures: number, retryAfterMs: number | null): number {
  const exp = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1))
  return Math.min(BACKOFF_CAP_MS, Math.max(exp, retryAfterMs ?? 0))
}

/** The receipt checked against the batch and account: null when it may be booked, else why not. */
export function receiptProblem(reply: SubmitReply, batch: ObservationBatch, account: Account): string | null {
  if (reply.batchId !== batch.batchId) return 'eqc-receipt-batch'
  if (reply.account.name !== account.name) return 'eqc-receipt-account'
  const sent = new Set(batch.events.map((e) => e.id))
  const seen = new Set<string>()
  for (const id of [...reply.accepted, ...reply.duplicates, ...reply.conflicts, ...reply.rejected.map((r) => r.id)]) {
    if (!sent.has(id) || seen.has(id)) return 'eqc-receipt-ids'
    seen.add(id)
  }
  return seen.size === sent.size ? null : 'eqc-receipt-incomplete'
}

const keptOf = (e: ObsEvent, code: string): KeptEvent =>
  e.kind === 'kill' ? { code, observedAt: e.observedAt, npc: e.npc, item: '', kill: true } : { code, observedAt: e.observedAt, npc: e.npc, item: e.item }

/** Book a checked receipt: delivered, kept, and the batch no longer in flight. */
export function bookReceipt(state: ObsState, batch: ObservationBatch, reply: SubmitReply): void {
  const byId = new Map(batch.events.map((e) => [e.id, e]))
  state.delivered.push(...reply.accepted, ...reply.duplicates)
  const issues: [string, string][] = [...reply.conflicts.map((id): [string, string] => [id, 'conflict']), ...reply.rejected.map((r): [string, string] => [r.id, r.code])]
  for (const [id, code] of issues) {
    const e = byId.get(id)
    if (e !== undefined) state.kept[id] = keptOf(e, code)
  }
  state.inFlight = null
}

async function signedInStatus(d: DrainDeps): Promise<StatusReply> {
  if (d.client.account() === null) {
    const creds = await d.credentials()
    if (creds === null) throw new WikiRefusal('eqc-no-password', 'no Bot password saved')
    await d.client.signIn(creds.username, creds.password)
    d.cache.status = null
  }
  if (d.cache.status !== null && d.now() - d.cache.at < STATUS_TTL_MS) return d.cache.status
  const st = await d.client.status()
  if (!st.enabled) throw new WikiRefusal('eoz-disabled', 'observation storage is turned off')
  if (!st.available) throw new WikiUncertain('eoz-schema-unavailable')
  d.cache.status = st
  d.cache.at = d.now()
  return st
}

/** A failed attempt booked: a stop, a batch kept whole, or a retry later. */
function fail(d: DrainDeps, e: unknown): DrainOutcome {
  const s = d.state
  const code = e instanceof WikiRefusal || e instanceof WikiUncertain ? e.code : 'eqc-error'
  s.lastError = code
  const spacing = batchSpacingMs(d.cache.status?.limits)
  d.cache.status = null
  if (code in STOP_CODES) {
    s.stopped = { code, message: STOP_CODES[code] }
    d.client.forget()
    d.save()
    return 'stopped'
  }
  if (BATCH_REFUSALS.has(code) && s.inFlight !== null) {
    for (const ev of s.inFlight.events) s.kept[ev.id] = keptOf(ev, code)
    s.inFlight = null
    s.nextAttemptAt = pacedFrom(d, spacing)
    d.save()
    return 'kept'
  }
  // badtoken that survived its one refresh: a fresh session next time.
  if (code === 'badtoken') d.client.forget()
  s.failures++
  s.nextAttemptAt = d.now() + backoffMs(s.failures, e instanceof WikiUncertain ? e.retryAfterMs : null)
  d.save()
  return 'retry'
}

/** One drain step. Never throws. */
export async function drainOnce(d: DrainDeps): Promise<DrainOutcome> {
  const s = d.state
  if (!s.enabled) return 'off'
  if (s.stopped !== null) return 'stopped'
  if (d.now() < s.nextAttemptAt) return 'waiting'
  let ready: ObsEvent[] = []
  if (s.inFlight === null) {
    const all = d.events()
    if (all === null) return 'no-data'
    ready = readyEvents(s, all)
    if (ready.length === 0) return 'idle'
  }
  try {
    const st = await signedInStatus(d)
    if (s.inFlight === null) {
      const batch = nextBatch(ready, d.clientVersion, st.limits)
      if (batch === null) return 'idle'
      // Saved BEFORE it is sent: an answer lost to a crash or a timeout resends this exact batch.
      s.inFlight = batch
      d.save()
    }
    const batch = s.inFlight
    const reply = await d.client.submit(batch)
    const problem = receiptProblem(reply, batch, d.client.account() ?? st.account)
    if (problem !== null) throw new WikiUncertain(problem)
    bookReceipt(s, batch, reply)
    s.failures = 0
    s.lastError = null
    s.lastSuccessAt = d.now()
    s.nextAttemptAt = pacedFrom(d, batchSpacingMs(st.limits))
    d.save()
    return 'sent'
  } catch (e) {
    return fail(d, e)
  }
}

/** How long the drain's timer waits after a step: until the next attempt is due (a hair after, see
 *  TIMER_SLACK_MS), or one spacing when nothing is scheduled (idle, off, between manual runs). */
export function nextStepDelay(state: ObsState, now: number): number {
  const due = state.nextAttemptAt - now
  return due > 0 ? due + TIMER_SLACK_MS : BATCH_SPACING_MS
}

/**
 * A step that found nothing ready, and what it read: the caller's key over the loot and kills
 * cursors, the character and the booked counts (service.ts). While the key holds, the next step
 * would read the same snapshots and find the same nothing, so it is skipped (efficiency review,
 * 2026-12-03: a 30 s re-read of loot, progression and kills with nothing new). The events are
 * still read again every IDLE_RECHECK_MS: a cursor can be missed while the engine restarts, a
 * credited kill can land a beat after its `kills` cursor, and the history merge follows a setting.
 */
export interface IdleMark {
  key: string
  at: number
}

export const IDLE_RECHECK_MS = 5 * 60_000

/** Whether a step may be skipped as idle: the mark's key unchanged and not yet due a re-read. */
export function stillIdle(mark: IdleMark | null, key: string, now: number): boolean {
  return mark !== null && mark.key === key && now - mark.at < IDLE_RECHECK_MS
}

export interface DrainLoop {
  /** Run a step after `ms` (sooner than the timer would): a mode change, a Send press. */
  kick(ms: number): void
  stop(): void
}

export interface LoopTimers {
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (t: unknown) => void
}

const realTimers: LoopTimers = {
  setTimeout: (fn, ms) => {
    const t = setTimeout(fn, ms)
    t.unref?.()
    return t
  },
  clearTimeout: (t) => clearTimeout(t as ReturnType<typeof setTimeout>)
}

/**
 * The drain's clock: run `step`, then wait exactly until the next attempt is due (`nextStepDelay`)
 * and run it again. One timer at a time; a timer that fires while a step is still working does
 * nothing, because that step schedules the next when it ends.
 */
export function startDrainLoop(step: () => Promise<void>, state: () => ObsState, now: () => number, timers: LoopTimers = realTimers): DrainLoop {
  let handle: unknown = null
  let busy = false
  let stopped = false
  const schedule = (ms: number): void => {
    if (stopped) return
    if (handle !== null) timers.clearTimeout(handle)
    handle = timers.setTimeout(() => void run(), ms)
  }
  async function run(): Promise<void> {
    handle = null
    if (busy) return
    busy = true
    try {
      await step()
    } catch {
      // A step books its own failures (drainOnce never throws); the clock keeps going regardless.
    } finally {
      busy = false
      schedule(nextStepDelay(state(), now()))
    }
  }
  schedule(nextStepDelay(state(), now()))
  return {
    kick: schedule,
    stop: () => {
      stopped = true
      if (handle !== null) timers.clearTimeout(handle)
      handle = null
    }
  }
}
