// history.ts — the older pulls the app keeps beside the newest (owner, 2026-11-28: "keep the last 3
// guide versions"; shared/guideVersions.ts). On a pull that writes a new data file, the outgoing
// file is copied byte for byte to `<historyDir>/<its pulledAt date>.json` first, and the older
// pulls past the limit are deleted. A pull on the same date as the outgoing one replaces it
// without a copy: one file per date. `--offline` keeps the date, so it never copies.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { historyDateOf, olderDropped, pulledDate } from '../../../src/shared/guideVersions'

/** The `pulledAt` of a data file's leveling guide, or undefined when the file states none. */
function pulledAtOf(bytes: Buffer): string | undefined {
  try {
    const file = JSON.parse(bytes.toString('utf8')) as { leveling?: { pulledAt?: unknown } }
    return typeof file.leveling?.pulledAt === 'string' ? file.leveling.pulledAt : undefined
  } catch {
    return undefined
  }
}

/**
 * Copies the data file about to be replaced to the history folder, named by its pull date. Returns
 * the path written, or undefined: no data file yet, no date in it, or the same date as `now`.
 */
export function archiveOutgoing(dataPath: string, historyDir: string, now: string): string | undefined {
  if (!existsSync(dataPath)) return undefined
  const bytes = readFileSync(dataPath)
  const pulledAt = pulledAtOf(bytes)
  if (pulledAt === undefined || pulledDate(pulledAt) === pulledDate(now)) return undefined
  mkdirSync(historyDir, { recursive: true })
  const path = join(historyDir, `${pulledDate(pulledAt)}.json`)
  writeFileSync(path, bytes)
  return path
}

/** The dates the history folder holds, as its file names state them. */
export function historyDates(historyDir: string): string[] {
  if (!existsSync(historyDir)) return []
  return readdirSync(historyDir)
    .map(historyDateOf)
    .filter((d): d is string => d !== null)
}

/** Deletes the older pulls past the limit; returns the paths deleted. */
export function pruneHistory(historyDir: string): string[] {
  const dropped = olderDropped(historyDates(historyDir)).map((date) => join(historyDir, `${date}.json`))
  for (const path of dropped) rmSync(path, { force: true })
  return dropped
}
