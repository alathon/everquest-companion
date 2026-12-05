// shared/logArchive/mergeCrawlKills.ts — the `crawlKills` module across an archive and the live log.
//
// Completed runs are history: the older side's runs, then the newer side's, a run both sides hold
// (same zone line, same completion) kept once, the newest CRAWL_RUNS_CAP kept, as the fold
// (`crawl_kills.rs`) keeps them. The live run is the present: the newer side's.

import { asCrawlKillsSnap, type CrawlKillsSnap } from '../crawlKills'

/** `crawl_kills.rs RUNS_CAP`. */
export const CRAWL_RUNS_CAP = 500

function isSnap(x: unknown): boolean {
  return x !== null && typeof x === 'object' && Array.isArray((x as { runs?: unknown }).runs)
}

/** `older` then `newer`, or null when either is not a crawlKills snapshot. */
export function mergeCrawlKills(older: unknown, newer: unknown): CrawlKillsSnap | null {
  if (!isSnap(older) || !isSnap(newer)) return null
  const a = asCrawlKillsSnap(older)
  const b = asCrawlKillsSnap(newer)
  const seen = new Set<string>()
  const runs = [...a.runs, ...b.runs].filter((r) => {
    const key = `${r.zone}|${String(r.doneTs)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { live: b.live, runs: runs.slice(Math.max(0, runs.length - CRAWL_RUNS_CAP)) }
}
