// shared/levelingGuideToken.ts — the Leveling guide's Dungeon Crawl reincarnation token: the zones
// that count and the fastest five (owner, 2026-11-28; requirements/leveling-zones.md). Moved out of
// levelingGuide.ts whole (2026-11-29) to keep that file under the line ceiling. The list follows the
// date: the classic eight, then the Kunark FAQ's eight from 2026-12-08 (Kunark plan item 8).

import { baseZoneName, type CrawlRow } from './levelingGuide'
import { eraNow } from './eraScope'
import { KUNARK_LAUNCH } from './planner/statCaps'

// ---- Dungeon Crawl reincarnation token ------------------------------------------------------------

/**
 * The zones whose Dungeon Crawls count toward a Dungeon Crawler's Reincarnation Token until Rulers of
 * Kunark (Dec 8, 2026). The 5 crawls are 5 DIFFERENT zones (owner ruling 2026-11-28, MEASURED.md "XP
 * per kill"): the FAQ says "5 of 8"; the patch notes' "5 Dungeon Crawls in any of the following
 * zones" is looser wording. So the fastest token is the sum of the 5 fastest zones, never 5 x one
 * zone. Names as the log's zone lines print them (the owner's token of 2026-11-19).
 */
export const CLASSIC_TOKEN_CRAWL_ZONES: readonly string[] = [
  'Permafrost Keep',
  'The Ruins of Old Guk',
  "Nagafen's Lair",
  'Kedge Keep',
  'The Ruins of Old Paineel',
  'The Plane of Hate',
  'The Plane of Fear',
  'Nektropos Castle'
]

/**
 * THE LIST FROM RULERS OF KUNARK (`KUNARK_LAUNCH`, 2026-12-08 local midnight): the Kunark FAQ's "5 of
 * 8: Chardok, Karnor's Castle, Sebilis, Charasis, Kaesora, City of Mist, Nurga, Droga"
 * (plans/2026-11-28-kunark/sources.md). The eight are a fact; the SPELLING is the zone table's long
 * name (`zones.ts`: Charasis is `Howling Stones`, Sebilis `Old Sebilis`, Nurga `Mines of Nurga`,
 * Droga `Temple of Droga`), not yet seen in a zone line. Check on launch day: the names the log's
 * `You have entered ...` lines give these crawls (every Kunark zone is revamped), whether a New
 * Sebilis crawl counts, and whether the classic eight still count (the same FAQ's other line: "complete
 * a set of Classic or Kunark dungeon crawls"); the task's `has been updated` line settles each. A crawl
 * whose name differs shows here as "not run" until this list matches.
 */
export const KUNARK_TOKEN_CRAWL_ZONES: readonly string[] = [
  'Chardok',
  "Karnor's Castle",
  'Old Sebilis',
  'Howling Stones',
  'Kaesora',
  'City of Mist',
  'Mines of Nurga',
  'Temple of Droga'
]

/** Is the Kunark list in force on `now`? It follows the server's date, never the Expansions boxes
 *  (the game's task does not change because a player unticked Kunark), as `levelCapNow` does. */
export const kunarkTokenListAt = (now: Date): boolean => now.getTime() >= KUNARK_LAUNCH.getTime()

/** The eight token zones on `now`. */
export const tokenCrawlZonesAt = (now: Date): readonly string[] =>
  kunarkTokenListAt(now) ? KUNARK_TOKEN_CRAWL_ZONES : CLASSIC_TOKEN_CRAWL_ZONES

/** The eight token zones today, on the app's clock (`eraNow`; the unit tests stand on `TEST_DAY`).
 *  Read at use, so a running app moves over at midnight. */
export const tokenCrawlZones = (): readonly string[] => tokenCrawlZonesAt(eraNow())

export const TOKEN_CRAWLS = 5

/** The token card's rules line. Before Dec 8 it carries what the developer's log showed (New Sebilis
 *  logged no task update); from Dec 8 only the FAQ's facts, since no Kunark crawl has been logged yet. */
export function tokenRulesText(kunark: boolean): string {
  const different = `They must be ${String(TOKEN_CRAWLS)} different zones: running the same zone again does not count toward the token (the FAQ: "5 of 8"`
  return kunark
    ? `Since Rulers of Kunark (Dec 8), a Dungeon Crawler's Reincarnation Token takes ${String(TOKEN_CRAWLS)} crawls in these Kunark zones (the FAQ's list). No weekly limit, but you must use the token you hold before the next one starts. ${different}).`
    : `Until Rulers of Kunark (Dec 8), a Dungeon Crawler's Reincarnation Token takes ${String(TOKEN_CRAWLS)} crawls in these zones. No weekly limit, but you must use the token you hold before the next one starts. New Sebilis does not count. ${different}, and players report having to fill in other zones).`
}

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

/** The eight zones with the runs; a `hidden` zone is listed but never one of the fastest five.
 *  `list` is today's eight (`tokenCrawlZones`) unless a caller passes the day's own. */
export function tokenZones(
  dc: readonly CrawlRow[],
  hidden: (zone: string) => boolean = () => false,
  list: readonly string[] = tokenCrawlZones()
): { zones: TokenZone[]; zonesRun: number; hoursPerToken: number | null } {
  const rows = list.map((zone): TokenZone => {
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
