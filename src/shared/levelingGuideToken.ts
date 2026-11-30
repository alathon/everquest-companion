// shared/levelingGuideToken.ts — the Leveling guide's Dungeon Crawl reincarnation token: the zones
// that count and the fastest five (owner, 2026-11-28; requirements/leveling-zones.md). Moved out of
// levelingGuide.ts whole (2026-11-29) to keep that file under the line ceiling.

import { baseZoneName, type CrawlRow } from './levelingGuide'

// ---- Dungeon Crawl reincarnation token ------------------------------------------------------------

/**
 * The zones whose Dungeon Crawls count toward a Dungeon Crawler's Reincarnation Token. CHANGES AT
 * RULERS OF KUNARK (Dec 8, 2026), when the list moves to Kunark dungeons (plans/2026-11-28-kunark-
 * readiness.md). The 5 crawls are 5 DIFFERENT zones (owner ruling 2026-11-28, MEASURED.md "XP per
 * kill"): the FAQ says "5 of 8"; the patch notes' "5 Dungeon Crawls in any of the following zones"
 * is looser wording. So the fastest token is the sum of the 5 fastest zones, never 5 x one zone.
 */
export const TOKEN_CRAWL_ZONES: readonly string[] = [
  'Permafrost Keep',
  'The Ruins of Old Guk',
  "Nagafen's Lair",
  'Kedge Keep',
  'The Ruins of Old Paineel',
  'The Plane of Hate',
  'The Plane of Fear',
  'Nektropos Castle'
]
export const TOKEN_CRAWLS = 5

export interface TokenZone {
  zone: string
  runs: number
  /** the fastest version run (D0 or a tier), by average minutes per run */
  fastest: { version: string; minutes: number } | null
  /** one of the fastest five */
  pick: boolean
}

/** A crawl zone's name without its difficulty and its Solo / Group instance mark. */
const crawlBase = (zone: string): string => baseZoneName(zone).replace(/ - (?:Solo|Group)$/, '')

/** The eight zones with the runs; a `hidden` zone is listed but never one of the fastest five. */
export function tokenZones(
  dc: readonly CrawlRow[],
  hidden: (zone: string) => boolean = () => false
): { zones: TokenZone[]; zonesRun: number; hoursPerToken: number | null } {
  const rows = TOKEN_CRAWL_ZONES.map((zone): TokenZone => {
    let fastest: TokenZone['fastest'] = null
    let runs = 0
    for (const [version, r, minutes] of dc) {
      if (crawlBase(version) !== zone || r < 1) continue
      runs += r
      if (!fastest || minutes < fastest.minutes) fastest = { version, minutes }
    }
    return { zone, runs, fastest, pick: false }
  })
  const run = rows.filter((r) => r.fastest).sort((a, b) => (a.fastest?.minutes ?? 0) - (b.fastest?.minutes ?? 0))
  const five = run.filter((r) => !hidden(r.zone)).slice(0, TOKEN_CRAWLS)
  for (const r of five) r.pick = true
  const minutes = five.reduce((sum, r) => sum + (r.fastest?.minutes ?? 0), 0)
  return {
    zones: [...run, ...rows.filter((r) => !r.fastest)],
    zonesRun: run.length,
    hoursPerToken: five.length === TOKEN_CRAWLS ? minutes / 60 : null
  }
}
