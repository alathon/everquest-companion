// ============================================================================
// factionsEvidenceMemo.test.mts — the faction evidence read is kept per log state (fork #20).
// ============================================================================
//
// Each ask used to read up to 32 MB of the log tail on main's thread, even when nothing had changed
// (the minute tick with the game closed), and asks arriving together each read it again. The read
// is now kept for the log's size and mtime and shared by asks in flight. To prove a kept answer is
// served without a read, the file is rewritten with different lines of the SAME length and its
// mtime put back: a read would see the new lines, a kept answer does not.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFactionEvidence, resetFactionEvidenceMemo } from '../src/main/factionsEvidence'
import { parseEqTimestamp } from '../src/shared/spellKey'

const at = (hms: string): number => parseEqTimestamp(`Sun Aug 02 ${hms} 2026`)
const line = (hms: string, text: string): string => `[Sun Aug 02 ${hms} 2026] ${text}`
const adj = (who: string, n: number): string => `Your faction standing with ${who} has been adjusted by ${n}.`

/** A whole second, so putting it back gives the very same mtime (a written file's has sub-ms digits). */
const STAMP = new Date('2026-08-02T12:00:00Z')

function logOf(lines: string[]): string {
  const logPath = join(mkdtempSync(join(tmpdir(), 'factionmemo-')), 'eqlog_Primitive_freeport.txt')
  writeFileSync(logPath, lines.map((l) => `${l}\r\n`).join(''))
  utimesSync(logPath, STAMP, STAMP)
  return logPath
}

/** Same length, other faction: a read would answer Heretixs, a kept answer Heretics. */
function swapSameSize(logPath: string, lines: string[]): void {
  const before = statSync(logPath)
  writeFileSync(logPath, lines.map((l) => `${l}\r\n`).join(''))
  utimesSync(logPath, STAMP, STAMP)
  const after = statSync(logPath)
  assert.equal(after.size, before.size)
  assert.equal(after.mtimeMs, before.mtimeMs)
}

test('a log that did not change is answered from the kept read', async () => {
  resetFactionEvidenceMemo()
  const logPath = logOf([line('10:00:00', 'You are hungry.'), line('10:01:00', adj('Heretics', -2))])
  const first = await readFactionEvidence(logPath, at('09:00:00'))
  assert.deepEqual(first?.rows, [{ name: 'Heretics', cap: null, sum: -2, hits: 1 }])
  swapSameSize(logPath, [line('10:00:00', 'You are hungry.'), line('10:01:00', adj('Heretixs', -2))])
  const second = await readFactionEvidence(logPath, at('09:00:00'))
  assert.deepEqual(second?.rows, first?.rows)
})

test('a log that grew is read again', async () => {
  resetFactionEvidenceMemo()
  const logPath = logOf([line('10:00:00', adj('Heretics', -2))])
  await readFactionEvidence(logPath, at('09:00:00'))
  appendFileSync(logPath, `${line('10:02:00', adj('Heretics', -3))}\r\n`)
  const r = await readFactionEvidence(logPath, at('09:00:00'))
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: -5, hits: 2 }])
})

test('another dump instant is another read', async () => {
  resetFactionEvidenceMemo()
  const logPath = logOf([line('10:00:00', adj('Heretics', -2)), line('11:00:00', adj('Heretics', -3))])
  assert.equal((await readFactionEvidence(logPath, at('09:00:00')))?.rows[0]?.sum, -5)
  assert.equal((await readFactionEvidence(logPath, at('10:30:00')))?.rows[0]?.sum, -3)
})

test('a later recent window is a filter of the kept read; an earlier one reads again', async () => {
  resetFactionEvidenceMemo()
  const logPath = logOf([line('10:00:00', adj('Heretics', -2)), line('10:20:00', adj('Heretics', -3))])
  const wide = await readFactionEvidence(logPath, at('09:00:00'), at('09:30:00'))
  assert.equal(wide?.recent?.[0]?.hits, 2)
  const later = await readFactionEvidence(logPath, at('09:00:00'), at('10:10:00'))
  assert.equal(later?.recent?.[0]?.hits, 1)
  assert.equal(later?.recentFromMs, at('10:10:00'))
  // Asking wider again cannot come from a read that dropped the 10:00 hit.
  const wideAgain = await readFactionEvidence(logPath, at('09:00:00'), at('09:30:00'))
  assert.equal(wideAgain?.recent?.[0]?.hits, 2)
})

test('asks in flight together share one read and each gets its own recent window', async () => {
  resetFactionEvidenceMemo()
  const logPath = logOf([line('10:00:00', adj('Heretics', -2)), line('10:20:00', adj('Heretics', -3))])
  const [a, b] = await Promise.all([
    readFactionEvidence(logPath, at('09:00:00'), at('09:30:00')),
    readFactionEvidence(logPath, at('09:00:00'), at('10:10:00'))
  ])
  assert.deepEqual(a?.rows, b?.rows)
  assert.equal(a?.recent?.[0]?.hits, 2)
  assert.equal(b?.recent?.[0]?.hits, 1)
})

test('a missing log still answers null and is not kept', async () => {
  resetFactionEvidenceMemo()
  const logPath = join(mkdtempSync(join(tmpdir(), 'factionmemo-')), 'eqlog_None_freeport.txt')
  assert.equal(await readFactionEvidence(logPath, at('09:00:00')), null)
  writeFileSync(logPath, `${line('10:00:00', adj('Heretics', 4))}\r\n`)
  assert.equal((await readFactionEvidence(logPath, at('09:00:00')))?.rows[0]?.sum, 4)
})
