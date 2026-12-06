// dropObsView — the words the "Send my loot to the wiki" card shows, from the status main sends
// (shared/dropObs.ts). Pure, so tests/dropObsView.test.mts pins them; DropObsSetting.tsx draws them.
//
// The card is read by a player, not a developer: no wiki error codes on their own, a count of what
// is left and roughly how long it takes, and a plain reason when something stops. Since 2026-11-28
// the count and the time left sit on a progress bar (`sendBar`), and `titleChipView` is the small
// copy the title bar may show (components/LootSendChip.tsx). Since 2026-11-29 kills are sent too:
// the counts say how many of each when there are kills, and stay "loot reports" when there are none.
// Since 2026-12-05 main reckons the time left itself (`msLeft`): a batch every 30 s, a steady
// trickle (the owner: "we shouldn't burst a bagillion messages in a short time span"), wider when
// the wiki asks for fewer batches an hour, and longer when the wiki's hour is already full.

import type { DropObsKeptItem, DropObsStatus } from '@shared/dropObs'
import { formatAge } from '../../lib/formatDate'

export const fmtCount = (n: number): string => n.toLocaleString('en-US')

const plural = (n: number, one: string, many: string): string => `${fmtCount(n)} ${n === 1 ? one : many}`

/** Where the player is in setting it up: no sign-in saved, saved but not yet working, or ready. */
export type SetupStage = 'no-sign-in' | 'not-signed-in' | 'signed-in'

export function setupStage(st: DropObsStatus): SetupStage {
  if (!st.hasPassword || st.username === '') return 'no-sign-in'
  return st.signedInAs === '' ? 'not-signed-in' : 'signed-in'
}

/** A failure the drain will retry by itself, in words. */
export function errorWords(code: string): string {
  if (code === 'eoz-rate-limit' || code === 'eqc-http-429') return 'The wiki asked the app to slow down'
  if (code === 'eoz-capacity' || code === 'eoz-schema-unavailable' || code === 'maxlag' || /^eqc-http-5\d\d$/.test(code)) return 'The wiki is busy'
  if (code === 'eqc-network') return 'Could not reach the wiki'
  return `The wiki did not answer clearly (${code})`
}

/** One report the wiki did not take, as the list names it: `Bone Chips from a rat`, `Kill of a rat`. */
export function keptLabel(k: Pick<DropObsKeptItem, 'item' | 'npc' | 'kill'>): string {
  return k.kill === true ? `Kill of ${k.npc}` : `${k.item} from ${k.npc}`
}

/** Why the wiki did not take one report. */
export function keptReason(code: string): string {
  if (code === 'conflict') return 'already reported with different details'
  if (code === 'eoz-invalid-batch' || code === 'eoz-batch-conflict') return `refused with its batch (${code})`
  return `refused (${code})`
}

/** Whole minutes of `ms`, rounded up. */
const minutesOf = (ms: number): number => Math.ceil(Math.max(0, ms) / 60_000)

/** `about 3 minutes`, `about 3 hours 6 minutes` for what is left to send (`ms`: main's `msLeft`). */
export function timeLeft(ms: number): string {
  const minutes = minutesOf(ms)
  if (minutes <= 1) return 'about a minute'
  if (minutes < 60) return `about ${String(minutes)} minutes`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const hours = `${String(h)} ${h === 1 ? 'hour' : 'hours'}`
  return m === 0 ? `about ${hours}` : `about ${hours} ${String(m)} ${m === 1 ? 'minute' : 'minutes'}`
}

/** `3h 6m`, `45m`, `1m`: the title bar's short form of `timeLeft`. */
export function shortTimeLeft(ms: number): string {
  const minutes = Math.max(1, minutesOf(ms))
  if (minutes < 60) return `${String(minutes)}m`
  const m = minutes % 60
  return m === 0 ? `${String(Math.floor(minutes / 60))}h` : `${String(Math.floor(minutes / 60))}h ${String(m)}m`
}

/** `just now`, `5 minutes ago`, `3 hours ago`, `2 days ago`. */
export function ago(at: number, now: number): string {
  return formatAge(at, now, 'long')
}

export type ProgressTone = 'info' | 'busy' | 'done' | 'warn'

export interface ProgressView {
  tone: ProgressTone
  /** The one line that says where things stand. */
  headline: string
  /** A second, quieter line; null when there is nothing to add. */
  detail: string | null
}

const joined = (parts: (string | null)[]): string | null => parts.filter((p): p is string => p !== null).join(' · ') || null

/** `1,234 loot reports from your log are ready to send.`, or with kills among them
 *  `1,234 reports from your log are ready to send: 1,000 loot, 234 kills.` */
function readyLine(left: number, kills: number): string {
  const verb = left === 1 ? 'is' : 'are'
  if (kills <= 0 || kills > left) return `${plural(left, 'loot report', 'loot reports')} from your log ${verb} ready to send.`
  return `${plural(left, 'report', 'reports')} from your log ${verb} ready to send: ${fmtCount(left - kills)} loot, ${plural(kills, 'kill', 'kills')}.`
}

const ALL_SENT_MANUAL = 'All sent. New loot and kills wait here until you press Send now.'

/** Off: what choosing a way to send would send. */
function offView(left: number, kills: number, sent: string | null): ProgressView {
  if (left === 0) return { tone: 'info', headline: 'No loot or kill reports waiting.', detail: sent }
  return { tone: 'info', headline: readyLine(left, kills), detail: sent ?? 'Choose how to send them above.' }
}

/** Manual, between runs: what Send now would send. */
function waitingView(left: number, kills: number, sent: string | null, last: string | null): ProgressView {
  if (left === 0) return { tone: 'done', headline: ALL_SENT_MANUAL, detail: joined([sent, last]) }
  return { tone: 'info', headline: readyLine(left, kills), detail: joined([sent, last]) ?? 'Press Send now to send them, newest first.' }
}

/** The quieter lines a view adds: what went so far, and when the last batch did. */
interface Lines {
  sent: string | null
  last: string | null
}

/** Sending (in the background, or a Send run): a retry waiting, sending, or caught up. */
function onView(st: DropObsStatus, left: number, { sent, last }: Lines, now: number): ProgressView {
  if (st.nextAttemptAt > 0 && st.lastError !== null) {
    const at = new Date(st.nextAttemptAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    return { tone: 'warn', headline: `${errorWords(st.lastError)}. Trying again at ${at}.`, detail: joined([`${fmtCount(left)} left`, sent]) }
  }
  if (left > 0) {
    // The next batch is more than a minute off (the wiki's hour already full, or it asks for fewer
    // batches an hour): the bar would sit still, so say why and when it moves.
    const at = st.nextAttemptAt - now > 60_000 ? new Date(st.nextAttemptAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null
    const wait = at === null ? null : `Batches go one at a time, spaced out so the wiki is not overloaded; the next goes at ${at}`
    return { tone: 'busy', headline: `Sending… ${fmtCount(left)} to go.`, detail: joined([wait, sent, last]) }
  }
  const headline = st.mode === 'manual' ? ALL_SENT_MANUAL : 'All caught up. New loot and kills are sent within a minute or so.'
  return { tone: 'done', headline, detail: joined([sent, last]) }
}

/** `340 reports sent so far`, `340 reports sent so far (300 loot, 40 kills)`; null before the first. */
function sentLine(st: DropObsStatus): string | null {
  if (st.delivered <= 0) return null
  const all = `${plural(st.delivered, 'report', 'reports')} sent so far`
  const kills = st.deliveredKills
  return kills > 0 && kills <= st.delivered ? `${all} (${fmtCount(st.delivered - kills)} loot, ${plural(kills, 'kill', 'kills')})` : all
}

/** What the status box says. `now` is passed in so the tests can pin it. */
export function progressView(st: DropObsStatus, now: number): ProgressView {
  const left = st.ready === null ? null : st.ready + st.inFlight
  const sent = sentLine(st)
  const last = st.lastSuccessAt > 0 ? `last sent ${ago(st.lastSuccessAt, now)}` : null
  if (st.stopped !== null) return { tone: 'warn', headline: `Sending stopped. ${st.stopped}`, detail: sent }
  if (left === null) return { tone: 'info', headline: 'Waiting for your log to load.', detail: sent }
  const kills = st.readyKills ?? 0
  if (st.mode === 'off') return offView(left, kills, sent)
  if (st.mode === 'manual' && !st.sendingNow) return waitingView(left, kills, sent, last)
  return onView(st, left, { sent, last }, now)
}

/** Where the bar stands: sending, waiting out a retry, stopped, finished, or not sending (off, or
 *  manual between runs). */
export type BarState = 'sending' | 'paused' | 'stopped' | 'done' | 'idle'

export interface SendBar {
  state: BarState
  tone: ProgressTone
  sent: number
  left: number
  total: number
  /** Sent over total, 0 to 1. */
  fraction: number
  /** `1,800 / 38,906`, the number at the end of the bar. */
  count: string
  /** `5%`, floored, so 100% means every report went. */
  percent: string
  /** `about 3 hours 6 minutes` while reports are going (or a retry is waiting); null otherwise. */
  timeLeft: string | null
}

function barState(st: DropObsStatus, left: number): BarState {
  if (st.stopped !== null) return 'stopped'
  if (left === 0) return 'done'
  if (st.mode === 'off' || (st.mode === 'manual' && !st.sendingNow)) return 'idle'
  return st.nextAttemptAt > 0 && st.lastError !== null ? 'paused' : 'sending'
}

const BAR_TONE: Record<BarState, ProgressTone> = { sending: 'busy', paused: 'warn', stopped: 'warn', done: 'done', idle: 'info' }

/**
 * The progress bar under the status line: what went against what went plus what is left. The
 * same status the words come from, nothing counted again. Null while the loot cannot be read, and
 * when nothing was ever sent and nothing is waiting (a bar of 0 / 0 says nothing).
 */
export function sendBar(st: DropObsStatus): SendBar | null {
  if (st.ready === null) return null
  const left = st.ready + st.inFlight
  const sent = st.delivered
  const total = sent + left
  if (total === 0) return null
  const state = barState(st, left)
  const fraction = sent / total
  return {
    state,
    tone: BAR_TONE[state],
    sent,
    left,
    total,
    fraction,
    count: `${fmtCount(sent)} / ${fmtCount(total)}`,
    percent: `${String(Math.floor(fraction * 100))}%`,
    timeLeft: (state === 'sending' || state === 'paused') && st.msLeft !== null ? timeLeft(st.msLeft) : null
  }
}

export interface TitleChipView {
  tone: ProgressTone
  fraction: number
  /** `5% · 3h 6m`, `5% · retrying`, `5% · stopped`. */
  text: string
  /** The hover: the count and the time left in full. */
  title: string
}

const CHIP_TAIL: Partial<Record<BarState, string>> = { paused: 'retrying', stopped: 'stopped' }

/**
 * The title-bar item, or null when it should not show: only while loot is being sent and some is
 * left (in the background, or a Send now run), a retry or a stop included. Off, manual between
 * runs and all caught up show nothing.
 */
export function titleChipView(st: DropObsStatus): TitleChipView | null {
  const bar = sendBar(st)
  if (bar === null || bar.left === 0 || st.mode === 'off') return null
  if (st.mode === 'manual' && !st.sendingNow) return null
  const ms = st.msLeft ?? 0
  const tail = CHIP_TAIL[bar.state] ?? shortTimeLeft(ms)
  const when = bar.state === 'stopped' ? 'Sending stopped' : bar.state === 'paused' ? `Waiting to retry, ${timeLeft(ms)} left` : `${timeLeft(ms)} left`
  return {
    tone: bar.tone,
    fraction: bar.fraction,
    text: `${bar.percent} · ${tail}`,
    title: `Loot and kills to the wiki: ${bar.count} sent. ${when.charAt(0).toUpperCase()}${when.slice(1)}. Click to open the settings.`
  }
}
