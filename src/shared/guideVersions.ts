// shared/guideVersions.ts — the last few pulls of the two community tradeskill guides, so a player
// can read the guides as they stood at an earlier pull (owner, 2026-11-28: "keep the last 3 guide
// versions").
//
// The newest pull is `src/main/data/tradeskillGuides.json`. Each accepted pull that replaces it
// first copies the outgoing file to `src/main/data/guideHistory/<YYYY-MM-DD>.json` (its `pulledAt`
// date) and drops the oldest past the limit (scripts/community/guides/history.ts). Main lists the
// older files without reading them and reads one only when a player picks it (ipc/tradeskills.ts).
// The pick is remembered per install (tradeskillMemory.ts); a pick the app no longer holds reads as
// the newest.
//
// PURE. Shared by main, the renderer, the pull script and the tests.

/** The newest pull and the older ones kept beside it. */
export const GUIDE_VERSIONS_KEPT = 3

/** Repo-relative folder of the older pulls. */
export const GUIDE_HISTORY_DIR = 'src/main/data/guideHistory'

const HISTORY_FILE = /(?:^|[\\/])(\d{4}-\d{2}-\d{2})\.json$/

/** The pull date an older pull's file is named by, or null for any other file. */
export function historyDateOf(path: string): string | null {
  return HISTORY_FILE.exec(path)?.[1] ?? null
}

/** The date part of a pull's `pulledAt` (ISO 8601, UTC): the name its file is kept under. */
export function pulledDate(pulledAt: string): string {
  return pulledAt.slice(0, 10)
}

/** Newest first. */
export function newestFirst(dates: readonly string[]): string[] {
  return [...new Set(dates)].sort((a, b) => b.localeCompare(a))
}

/** The older pulls to keep beside the newest: the newest `GUIDE_VERSIONS_KEPT - 1` dates, newest first. */
export function olderKept(dates: readonly string[]): string[] {
  return newestFirst(dates).slice(0, GUIDE_VERSIONS_KEPT - 1)
}

/** The older pulls past the limit, to delete. */
export function olderDropped(dates: readonly string[]): string[] {
  return newestFirst(dates).slice(GUIDE_VERSIONS_KEPT - 1)
}

/** A stored pick as a date the app holds, or null for the newest (no pick, or one no longer kept). */
export function asGuideVersion(raw: string | null, older: readonly string[]): string | null {
  return raw !== null && older.includes(raw) ? raw : null
}

export const GUIDE_VERSION_LABEL = 'Guide version'

export const GUIDE_VERSION_TIP = `Which pull of the two community guides the Tradeskills section reads. The newest unless you pick an older one; the app keeps the last ${String(GUIDE_VERSIONS_KEPT)}.`

/** One choice in the picker: "2026-11-28 (newest)", or an older pull's date. */
export function guideVersionText(date: string, newest: boolean): string {
  return newest ? `${date} (newest)` : date
}
