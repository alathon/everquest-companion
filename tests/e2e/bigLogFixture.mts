/**
 * bigLogFixture.mts - a LARGE staged log, written at run time, for the specs whose subject is the
 * wait while the engine reads a long log (owner, 2026-12-05: "there was ZERO indication something
 * was loading still").
 *
 * WHY AT RUN TIME. `tests/fixtures/` is an engine input (the cargo tests read it) and lives in a
 * public repo; tens of megabytes there would cost every clone and every engine-change gate. The
 * bulk here is the committed combat fixture's own lines, repeated with fresh, ever-later stamps so
 * the engine folds them as ordinary play, and the committed `tail` fixture goes LAST, unchanged, so
 * what the spec asserts after the read is the small fixture's own content.
 */

import { closeSync, openSync, readFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './build.mjs'
import { stageFixture, stamp, type FixtureLog } from './logFixture.mjs'

const FIXTURES = join(ROOT, 'tests', 'fixtures')

/** `[Wed Aug 05 20:41:10 2026] text` -> `text`. */
function bodyOf(line: string): string | null {
  const close = line.indexOf('] ')
  return line.startsWith('[') && close > 0 ? line.slice(close + 2) : null
}

/**
 * Stage `tail` with about `megabytes` of earlier play written in front of it. The filler ends a
 * day before the tail's first line, so the tail's own timeline is untouched.
 */
export function stageBigLog(tail: string, megabytes: number, filler = 'e2e-combat.log'): FixtureLog {
  const log = stageFixture(tail)
  const tailText = readFileSync(log.logPath, 'utf8')
  const bodies = readFileSync(join(FIXTURES, filler), 'utf8')
    .split(/\r?\n/)
    .map(bodyOf)
    .filter((b): b is string => b !== null)
  const target = megabytes * 1024 * 1024
  // Two lines a second, ending a day before 2025-01-01: the fixtures are all later than that.
  const lines = Math.ceil(target / 80)
  const startMs = Date.UTC(2024, 11, 31) - Math.ceil(lines / 2) * 1000
  const fd = openSync(log.logPath, 'w')
  try {
    let written = 0
    let i = 0
    let chunk: string[] = []
    while (written < target) {
      const line = `${stamp(new Date(startMs + Math.floor(i / 2) * 1000))} ${bodies[i % bodies.length]}\n`
      chunk.push(line)
      written += line.length
      i += 1
      if (chunk.length >= 20_000) {
        writeSync(fd, chunk.join(''))
        chunk = []
      }
    }
    chunk.push(tailText)
    writeSync(fd, chunk.join(''))
  } finally {
    closeSync(fd)
  }
  return log
}
