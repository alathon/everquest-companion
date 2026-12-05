import type { LevelEvent } from './types'
import type { ProgressionSnap } from './progressionTypes'
import { rangeStats, zoneIdKey } from './progressionStats'
import { maxCharacterLevel } from './planner/statCaps'

export interface JourneyInput {
  levels: readonly LevelEvent[]
  snap: ProgressionSnap
  startTs: number
  startLevel: number
  /** Estimated starts may precede the first level event known to belong to this trio. */
  levelEvidenceFromTs?: number
}

export interface JourneySegment {
  fromLevel: number
  toLevel: number
  startedTs: number
  endedTs: number
  complete: boolean
  stopped: boolean
  partial: boolean
  activeMs: number | null
  zones: { key: string; name: string; activeMs: number }[]
}

interface Boundary {
  fromLevel: number
  startedTs: number
  known: boolean
  partial: boolean
}

function segment(
  input: JourneyInput,
  boundary: Boundary,
  end: { level: number; ts: number; known: boolean; complete: boolean; partial: boolean; stopped?: boolean }
): JourneySegment {
  const stats = rangeStats({ snap: input.snap, range: { t0: boundary.startedTs, t1: end.ts } })
  const missing = !boundary.known || !end.known || stats.clipped ||
    boundary.startedTs < historyStart(input.snap)
  return {
    fromLevel: boundary.fromLevel,
    toLevel: end.level,
    startedTs: boundary.startedTs,
    endedTs: end.ts,
    complete: end.complete,
    stopped: end.stopped ?? false,
    partial: boundary.partial || end.partial || missing,
    activeMs: missing ? null : stats.activeMs,
    zones: missing ? [] : stats.zones.map((row) => ({
      key: zoneIdKey(row.zone), name: row.zone, activeMs: row.activeMs
    }))
  }
}

function historyStart(snap: ProgressionSnap): number {
  const columns = [snap.expTs, snap.killTs, snap.lootTs, snap.zoneStart, snap.offlineStart,
    snap.levelTs, snap.aaGainTs, snap.witnessTs]
  return Math.min(...columns.map((column) => column[0] ?? Infinity))
}

function validInput(input: JourneyInput): boolean {
  return Number.isFinite(input.startTs) && Number.isFinite(input.snap.lastTs) &&
    input.startTs > 0 && input.snap.lastTs > input.startTs &&
    (input.levelEvidenceFromTs === undefined || (Number.isFinite(input.levelEvidenceFromTs) &&
      input.levelEvidenceFromTs >= input.startTs)) &&
    Number.isInteger(input.startLevel) && input.startLevel >= 1 &&
    input.startLevel < maxCharacterLevel(new Date(input.startTs))
}

/** Active time uses the existing five-minute idle classifier and recorded offline spans.
 * Unknown milestone dates retain the observed bounds, but never invent a duration.
 */
export function levelingJourney(input: JourneyInput): JourneySegment[] {
  if (!validInput(input)) return []
  const levels = input.levels.filter((event) => Number.isFinite(event.ts) &&
    Number.isInteger(event.level) && event.level >= 1 &&
    event.ts >= (input.levelEvidenceFromTs ?? input.startTs) && event.ts <= input.snap.lastTs).sort((a, b) => a.ts - b.ts)
  const first = Math.max(1, Math.floor(input.startLevel / 10) * 10)
  let boundary: Boundary = {
    fromLevel: first, startedTs: input.startTs, known: true, partial: input.startLevel !== first
  }
  let lastLevel = input.startLevel
  const rows: JourneySegment[] = []
  for (const event of levels) {
    const cap = maxCharacterLevel(new Date(event.ts))
    const target = Math.min(Math.floor(boundary.fromLevel / 10) * 10 + 10, cap)
    if (event.level < lastLevel) {
      rows.push(segment(input, boundary, {
        level: target, ts: event.ts, known: true, complete: false, partial: true, stopped: true
      }))
      return rows
    }
    lastLevel = event.level
    while (event.level >= Math.min(Math.floor(boundary.fromLevel / 10) * 10 + 10, cap)) {
      const milestone = Math.min(Math.floor(boundary.fromLevel / 10) * 10 + 10, cap)
      const known = event.level === milestone
      rows.push(segment(input, boundary, {
        level: milestone, ts: event.ts, known, complete: true, partial: !known
      }))
      if (milestone === cap) return rows
      boundary = { fromLevel: milestone, startedTs: event.ts, known, partial: !known }
    }
  }
  if (boundary.startedTs < input.snap.lastTs) {
    rows.push(segment(input, boundary, {
      level: Math.min(Math.floor(boundary.fromLevel / 10) * 10 + 10,
        maxCharacterLevel(new Date(input.snap.lastTs))),
      ts: input.snap.lastTs, known: true, complete: false, partial: false
    }))
  }
  return rows
}
