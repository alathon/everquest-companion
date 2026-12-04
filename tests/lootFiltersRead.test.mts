import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readActiveLootFilters, readLootFilters } from '../src/main/lootFilters'
import { LOOT_FILTER_MAX_BYTES } from '../src/shared/lootFilters'

const active = { name: 'Primitive', server: 'freeport', logPath: '/unused/eqlog.txt' }
const content = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME\n1^4^0^Epic item\n'

async function folder(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'loot-filter-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('reads only the active character file, matching Windows case on Linux too', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'UserData'))
  await writeFile(join(root, 'UserData', 'lf_PRIMITIVE_FREEPORT.INI'), content)
  await writeFile(join(root, 'UserData', 'LF_Other_freeport.ini'), 'invalid')
  assert.deepEqual(await readLootFilters(root, active), {
    status: 'ready', character: 'Primitive@freeport', file: 'lf_PRIMITIVE_FREEPORT.INI',
    entries: [{ itemId: 1, filterId: 4, name: 'Epic item' }], skippedRows: 0
  })
})

test('distinguishes no active character, missing files, unreadable directory and invalid data', async (t) => {
  const root = await folder(t)
  assert.deepEqual(await readLootFilters(root, null), { status: 'unavailable', reason: 'no-character' })
  assert.equal((await readLootFilters(root, active)).status, 'unavailable')
  assert.deepEqual(await readLootFilters(root, active), {
    status: 'unavailable', reason: 'missing', character: 'Primitive@freeport', file: 'LF_Primitive_freeport.ini'
  })
  await writeFile(join(root, 'userdata'), 'not a directory')
  const unreadable = await readLootFilters(root, active)
  assert.ok(unreadable.status === 'unavailable' && unreadable.reason === 'unreadable')
})

test('rejects unsafe identity, invalid headers and oversized files', async (t) => {
  const root = await folder(t)
  for (const name of ['../other', 'A/B', 'A\\B', 'A:other', '']) {
    const result = await readLootFilters(root, { ...active, name })
    assert.ok(result.status === 'unavailable' && result.reason === 'invalid')
  }
  await mkdir(join(root, 'userdata'))
  const file = join(root, 'userdata', 'LF_Primitive_freeport.ini')
  for (const data of ['bad header', 'x'.repeat(LOOT_FILTER_MAX_BYTES + 1)]) {
    await writeFile(file, data)
    const result = await readLootFilters(root, active)
    assert.ok(result.status === 'unavailable' && result.reason === 'invalid')
  }
})

test('discards a reply when the active character changes during the read', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'userdata'))
  await writeFile(join(root, 'userdata', 'LF_Primitive_freeport.ini'), content)
  let current = active
  const pending = readActiveLootFilters(root, () => current)
  current = { ...active, name: 'Other' }
  assert.deepEqual(await pending, { status: 'unavailable', reason: 'no-character' })
  current = active
  assert.equal((await readActiveLootFilters(root, () => current)).status, 'ready')
})


test('reads legacy Latin-1 names and explicitly BOM-marked UTF-8 names', async (t) => {
  const root = await folder(t)
  await mkdir(join(root, 'userdata'))
  const file = join(root, 'userdata', 'LF_Primitive_freeport.ini')
  for (const data of [Buffer.from(content.replace('Epic item', 'Café'), 'latin1'), Buffer.from('\ufeff' + content.replace('Epic item', 'Café'), 'utf8')]) {
    await writeFile(file, data)
    const result = await readLootFilters(root, active)
    assert.ok(result.status === 'ready')
    assert.equal(result.entries[0].name, 'Café')
  }
})
