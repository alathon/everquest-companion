import type { LevelEvent } from './types'

/** Owner-approved estimate for a trio begun at level 1: ten minutes before its level-2 ding. */
export function estimatedJourneyStart(levels: readonly LevelEvent[]): number | null {
  let latest: number | null = null
  for (const event of levels) {
    if (event.level === 2 && Number.isFinite(event.ts) && (latest === null || event.ts > latest)) latest = event.ts
  }
  return latest === null ? null : latest - 10 * 60_000
}
