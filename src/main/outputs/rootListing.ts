// ============================================================================
// outputs/rootListing.ts — the install root's file names, listed once per moment.
// ============================================================================
//
// Discovery (discovery.ts) lists the WHOLE install root to find a dump: 3,257 entries on the owner's
// machine, 2 ms a listing, and `outputStatuses` asks once per kind, three times per tab switch
// (docs/community/audits/2026-12-03-efficiency-review.md, Main process). The names are kept for
// LISTING_TTL_MS and dropped the moment the shared root watcher sees a file appear (watch.ts), so a
// new dump is found as soon as anything is told about it. Only the NAMES are kept: discovery still
// stats every candidate on every ask, so a rewrite's new mtime and a deleted file are seen at once,
// and a dump deleted and written again under the same name is found again from the same list.
//
// A leaf on purpose (fs only): watch.ts imports it, and the watcher's unit test loads watch.ts
// without Electron.

import { readdirSync } from 'fs'

/** How long a listing answers without the watcher's word; the cap on how late a new name nobody
 *  watched for can be found. */
export const LISTING_TTL_MS = 2_000

let kept: { dir: string; at: number; names: string[] } | null = null

/** `dir`'s file names, listed at most once per LISTING_TTL_MS. Throws as `readdirSync` does. */
export function rootListing(dir: string, now: number = Date.now()): string[] {
  if (kept !== null && kept.dir === dir && now - kept.at >= 0 && now - kept.at < LISTING_TTL_MS) return kept.names
  const names = readdirSync(dir)
  kept = { dir, at: now, names }
  return names
}

/** A file appeared in a watched root: the next ask lists it again. */
export function forgetRootListing(): void {
  kept = null
}
