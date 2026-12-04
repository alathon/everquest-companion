// ============================================================================
// logArchiveJoinLive.test.mts — the join streams its bytes (src/main/logArchive/joinLive.ts).
// ============================================================================
//
// Put back and the launch recovery read and wrote whole logs synchronously, freezing every window
// for seconds on a log of hundreds of MB (docs/community/audits/2026-12-03-efficiency-review.md,
// Main process). The stopped-try cases are in logArchivePutBack.test.mts and
// logArchiveRecover.test.mts; here, on temp files of several MB: the joined bytes are exactly the
// archive's then the live log's, the event loop turns while they move, and the prefix check reads
// past its first chunk.

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isPrefixOf, joinAndName } from '../src/main/logArchive/joinLive'

const roots: string[] = []
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})

function folder(): string {
  const root = mkdtempSync(join(tmpdir(), 'logjoinlive-'))
  roots.push(root)
  return root
}

/** `n` bytes of log-shaped text, `tag` in every line so two of them never match by accident. */
function lines(tag: string, n: number): Buffer {
  const line = `[Mon Aug 03 09:00:00 2026] ${tag} line of the log\r\n`
  return Buffer.from(line.repeat(Math.ceil(n / line.length))).subarray(0, n)
}

test('join: a live log of several MB lands after the joined file, under the log\'s name, with the event loop turning', async () => {
  const root = folder()
  const logPath = join(root, 'eqlog_Primitive_freeport.txt')
  const joined = join(root, 'seg.restoring')
  const archived = lines('archived', 3 * (1 << 20) + 17)
  const live = lines('live', 5 * (1 << 20) + 3)
  writeFileSync(joined, archived)
  writeFileSync(logPath, live)
  let turns = 0
  const tick = setInterval(() => (turns += 1), 0)
  try {
    const how = await joinAndName(logPath, joined, join(root, 'seg'), {})
    assert.equal(how, 'link')
  } finally {
    clearInterval(tick)
  }
  assert.ok(readFileSync(logPath).equals(Buffer.concat([archived, live])), 'every byte, in order')
  assert.deepEqual(readdirSync(root).filter((f) => f.endsWith('.part')), [], 'the piece is gone once it is added')
  assert.ok(existsSync(joined), 'the joined file is left for the caller to remove')
  assert.ok(turns > 0, 'the bytes moved without holding the main thread')
})

test('join: on a drive without hard links the joined file is copied into place, created exclusively', async () => {
  const root = folder()
  const logPath = join(root, 'eqlog_Primitive_freeport.txt')
  const joined = join(root, 'seg.restoring')
  const archived = lines('archived', 2 * (1 << 20) + 5)
  const live = lines('live', 1 << 20)
  writeFileSync(joined, archived)
  writeFileSync(logPath, live)
  const how = await joinAndName(logPath, joined, join(root, 'seg'), {
    link: () => {
      throw Object.assign(new Error('EXDEV: refused'), { code: 'EXDEV' })
    }
  })
  assert.equal(how, 'copy')
  assert.ok(readFileSync(logPath).equals(Buffer.concat([archived, live])))
})

test('join: the prefix check compares past its first 1 MB chunk', async () => {
  const root = folder()
  const big = lines('same', 3 * (1 << 20))
  const small = Buffer.from(big.subarray(0, (1 << 20) + 100))
  writeFileSync(join(root, 'big'), big)
  writeFileSync(join(root, 'small'), small)
  assert.equal(await isPrefixOf(join(root, 'small'), join(root, 'big')), true)
  small[(1 << 20) + 50] ^= 1
  writeFileSync(join(root, 'small'), small)
  assert.equal(await isPrefixOf(join(root, 'small'), join(root, 'big')), false, 'a byte past the first chunk differs')
  assert.equal(await isPrefixOf(join(root, 'big'), join(root, 'small')), false, 'longer is never a prefix')
  writeFileSync(join(root, 'empty'), '')
  assert.equal(await isPrefixOf(join(root, 'empty'), join(root, 'big')), true, 'an empty file is the start of any file')
})
