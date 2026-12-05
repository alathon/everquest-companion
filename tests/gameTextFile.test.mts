// The shared game-file helpers: per-character file names (shared/characterFileName.ts) and the
// bounded find-and-read of a game text file (main/gameTextFile.ts), on a temp folder.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { characterFileName, characterStem, matchFileName } from '../src/shared/characterFileName'
import { decodeGameText, findGameFile, readGameText, sameStamp } from '../src/main/gameTextFile'

test('character file names: the game spelling, refused when a part could leave the folder', () => {
  const c = { name: 'Drywrought', server: 'oggok' }
  assert.equal(characterStem(c), 'Drywrought_oggok')
  assert.equal(characterFileName(c, 'LF_', '.ini'), 'LF_Drywrought_oggok.ini')
  assert.equal(characterFileName(c, 'eqlog_', '.txt'), 'eqlog_Drywrought_oggok.txt')
  for (const name of ['', '..', 'a.b', 'a/b', 'a\\b', 'a:b', ' a']) assert.equal(characterFileName({ name, server: 'oggok' }, 'LF_', '.ini'), null, name)
  assert.equal(characterFileName({ name: 'A', server: '../x' }, 'LF_', '.ini'), null)
})

test('matchFileName folds case and refuses two spellings', () => {
  assert.deepEqual(matchFileName(['a.ini', 'LF_X_y.INI'], 'lf_x_Y.ini'), { name: 'LF_X_y.INI' })
  assert.equal(matchFileName(['a.ini'], 'b.ini'), null)
  assert.equal(matchFileName(['LF_X_y.ini', 'lf_x_y.ini'], 'LF_X_Y.INI'), 'ambiguous')
})

async function folder(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'game-text-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('findGameFile: exact or case folded, with a stamp; missing and folder answers', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'UserData'))
  await writeFile(join(root, 'UserData', 'GN_A_b.txt'), 'hello')
  const found = await findGameFile(root, 'userdata', 'gn_a_B.TXT')
  assert.ok(found.ok)
  assert.equal(found.name.toLowerCase(), 'gn_a_b.txt')
  assert.equal(found.stamp.size, 5)
  assert.deepEqual(await findGameFile(root, 'userdata', 'nope.txt'), { ok: false, problem: 'missing' })
  assert.deepEqual(await findGameFile(root, 'nothere', 'nope.txt'), { ok: false, problem: 'missing' })
  assert.deepEqual(await findGameFile(root, 'UserData'), { ok: false, problem: 'unreadable' })
})

test('readGameText: Latin-1, UTF-8 behind a BOM, a cap that refuses before reading', async (t) => {
  const root = await folder(t)
  const file = join(root, 'x.ini')
  await writeFile(file, Buffer.from('Café', 'latin1'))
  const read = await readGameText(file)
  assert.ok(read.ok)
  assert.equal(read.text, 'Café')
  assert.ok(sameStamp(read.stamp, { mtimeMs: read.stamp.mtimeMs, size: 4 }))
  assert.equal(decodeGameText(Buffer.from('\ufeffCafé', 'utf8')), 'Café')
  await writeFile(file, 'x'.repeat(11))
  assert.deepEqual(await readGameText(file, 10), { ok: false, problem: 'too-large' })
  assert.deepEqual(await readGameText(join(root, 'gone.ini')), { ok: false, problem: 'missing' })
})
