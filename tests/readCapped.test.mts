// readCapped — the picture inbox's read (src/main/pictureInbox.ts): a file over the cap is refused on
// its size and never read whole (quick review 2026-11-12, item 6).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs, { mkdtempSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileCapped } from '../src/main/readCapped'

const file = (bytes: number): string => {
  const p = join(mkdtempSync(join(tmpdir(), 'readcapped-')), 'pic.png')
  writeFileSync(p, Buffer.alloc(bytes, 7))
  return p
}

test('readFileCapped: a file at or under the cap comes back whole', () => {
  assert.equal(readFileCapped(file(10), 10)?.length, 10)
  assert.deepEqual(readFileCapped(file(3), 10), Buffer.from([7, 7, 7]))
})

test('readFileCapped: a file over the cap is null', () => {
  assert.equal(readFileCapped(file(11), 10), null)
})

test('readFileCapped: a file over the cap is refused on its size, before any read', (t) => {
  const p = file(11)
  // The built-in's named exports follow the patched object once synced (node:module).
  const read = t.mock.method(fs, 'readFileSync')
  syncBuiltinESMExports()
  t.after(() => {
    read.mock.restore()
    syncBuiltinESMExports()
  })
  assert.equal(readFileCapped(p, 10), null)
  assert.equal(read.mock.callCount(), 0, 'never read')
  assert.equal(readFileCapped(p, 11)?.length, 11)
  assert.equal(read.mock.callCount(), 1, 'the seam sees a read under the cap')
})

test('readFileCapped: a missing file throws, as the read did', () => {
  assert.throws(() => readFileCapped(join(tmpdir(), 'readcapped-none', 'x.png'), 10), /ENOENT/)
})
