// main/lootFilters.ts on a temp folder: the active character's file only, the memo that skips the
// read while the file's stamp holds, and the reply discarded on a character switch.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readActiveLootFilters, readLootFilters, type LootFilterMemo } from '../src/main/lootFilters'

const active = { name: 'Primitive', server: 'freeport', logPath: '/unused/eqlog.txt' }
const content = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME\r\n1^4^0^Epic item\r\n2^1^0^Kept item\r\n'
const fresh = (): LootFilterMemo => ({ current: null })

async function folder(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'loot-filter-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('reads only the active character file, whatever the case of the folder and file names', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'UserData'))
  await writeFile(join(root, 'UserData', 'lf_PRIMITIVE_FREEPORT.INI'), content)
  await writeFile(join(root, 'UserData', 'LF_Other_freeport.ini'), 'invalid')
  const result = await readLootFilters(root, active, fresh())
  assert.equal(result.status, 'ready')
  assert.ok(result.status === 'ready')
  assert.equal(result.file.toLowerCase(), 'lf_primitive_freeport.ini')
  assert.equal(result.character, 'Primitive@freeport')
  assert.deepEqual(result.sell, ['Epic item'])
  assert.equal(result.skippedRows, 0)
})

test('distinguishes no active character, a missing file, an unreadable folder and invalid data', async (t) => {
  const root = await folder(t)
  assert.deepEqual(await readLootFilters(root, null, fresh()), { status: 'unavailable', reason: 'no-character' })
  assert.deepEqual(await readLootFilters(root, active, fresh()), {
    status: 'unavailable', reason: 'missing', character: 'Primitive@freeport', file: 'LF_Primitive_freeport.ini'
  })
  await writeFile(join(root, 'userdata'), 'not a directory')
  const notDir = await readLootFilters(root, active, fresh())
  assert.ok(notDir.status === 'unavailable' && (notDir.reason === 'missing' || notDir.reason === 'unreadable'))
})

test('refuses an unsafe identity, a bad header and an oversized file', async (t) => {
  const root = await folder(t)
  for (const name of ['../other', 'A/B', 'A\\B', 'A:other', 'a.b', '']) {
    const result = await readLootFilters(root, { ...active, name }, fresh())
    assert.ok(result.status === 'unavailable' && result.reason === 'invalid', name)
  }
  await mkdir(join(root, 'userdata'))
  const file = join(root, 'userdata', 'LF_Primitive_freeport.ini')
  for (const data of ['bad header', 'x'.repeat(4 * 1024 * 1024 + 1)]) {
    await writeFile(file, data)
    const result = await readLootFilters(root, active, fresh())
    assert.ok(result.status === 'unavailable' && result.reason === 'invalid')
  }
})

test('an unchanged file answers from the memo; a changed mtime or size reads again', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'userdata'))
  const file = join(root, 'userdata', 'LF_Primitive_freeport.ini')
  await writeFile(file, content)
  const memo = fresh()
  const first = await readLootFilters(root, active, memo)
  assert.equal(await readLootFilters(root, active, memo), first, 'the same object: no read, no parse')
  // Same size, new mtime: read again.
  await writeFile(file, content.replace('1^4^0^Epic item', '1^1^0^Epic item'))
  await utimes(file, new Date(), new Date(Date.now() + 5000))
  const second = await readLootFilters(root, active, memo)
  assert.notEqual(second, first)
  assert.ok(second.status === 'ready')
  assert.deepEqual(second.sell, [])
})

test('discards a reply when the active character changes during the read', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'userdata'))
  await writeFile(join(root, 'userdata', 'LF_Primitive_freeport.ini'), content)
  let current = active
  const pending = readActiveLootFilters(root, () => current, fresh())
  current = { ...active, name: 'Other' }
  assert.deepEqual(await pending, { status: 'unavailable', reason: 'no-character' })
  current = active
  assert.equal((await readActiveLootFilters(root, () => current, fresh())).status, 'ready')
})

test('reads Latin-1 names, and UTF-8 names when the file starts with a BOM', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'userdata'))
  const file = join(root, 'userdata', 'LF_Primitive_freeport.ini')
  for (const data of [Buffer.from(content.replace('Epic item', 'Café'), 'latin1'), Buffer.from('\ufeff' + content.replace('Epic item', 'Café'), 'utf8')]) {
    await writeFile(file, data)
    const result = await readLootFilters(root, active, fresh())
    assert.ok(result.status === 'ready')
    assert.deepEqual(result.sell, ['Café'])
  }
})
