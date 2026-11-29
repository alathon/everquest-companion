// readCapped — a whole file's bytes, or null when it is larger than a cap, without reading one that
// already is (quick review 2026-11-12: the picture inbox read a file whole before its 40 MB cap was
// applied). Kept apart from pictureInbox.ts, which imports electron, so a unit test can reach it.

import { readFileSync, statSync } from 'fs'

/**
 * The bytes at `path`, or null when the file holds more than `maxBytes`. The size is checked before
 * the read, so a file over the cap is never read; the length is checked again after it, since the
 * file can grow between the two. A file that cannot be read throws, as `readFileSync` does.
 */
export function readFileCapped(path: string, maxBytes: number): Buffer | null {
  if (statSync(path).size > maxBytes) return null
  const bytes = readFileSync(path)
  return bytes.length > maxBytes ? null : bytes
}
