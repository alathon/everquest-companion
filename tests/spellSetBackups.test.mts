// THE APP'S COPIES OF A CHARACTER FILE, KEPT FOR ITS SPELL SETS (fork #13): the pure rules
// (src/shared/spellSetBackups.ts) and the disk half (src/main/spellSetBackups.ts) on a real folder
// under os.tmpdir(). Never the game's own folder: the disk half is handed bytes, not a game path.
//
// The ini is written here from the format measured on 2026-11-29 (spellSetsFile.test.mts's shape),
// with a Latin-1 byte outside the section so "byte for byte" is checked.

import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { backUpSpellSets, type BackupIo, listSpellSetBackups, nodeBackupIo, readSpellSetBackup } from '../src/main/spellSetBackups'
import {
  backupLabel,
  backupsNewestFirst,
  copyNameLabel,
  diffSets,
  isBackupOf,
  isCharacterFileName,
  newestBackup,
  planSpellSetBackup,
  setsChanged,
  SPELL_SET_BACKUPS_KEPT
} from '../src/shared/spellSetBackups'
import { parseSpellSets, SPELL_SET_SLOTS } from '../src/shared/spellSetsFile'

const INI = 'Drywrought_oggok_LO1.ini'
const ORIGINAL = `${INI}.companion-original-2026-11-20.bak`
const LAST_1 = `${INI}.companion-last-2026-11-21_080000.bak`
const LAST_2 = `${INI}.companion-last-2026-11-22_093015.bak`

function ini(sets: [string, number[]][], other = 'Page2Button1Name=Assist'): string {
  const lines = ['[Defaults]', 'Note=caf\xe9', '[SpellLoadouts]']
  for (let n = 1; n <= SPELL_SET_SLOTS; n++) lines.push(`SpellLoadout${String(n)}.inuse=${n <= sets.length ? '1' : '0'}`)
  sets.forEach(([name, gems], i) => {
    lines.push(`SpellLoadout${String(i + 1)}.name=${name}`)
    for (let g = 1; g <= 14; g++) lines.push(`SpellLoadout${String(i + 1)}.slot${String(g)}=${String(gems[g - 1] ?? -1)}`)
  })
  lines.push('[Socials]', other, '')
  return lines.join('\r\n')
}

const BUFFS: [string, number[]] = ['Buffs', [158, 170, 61]]
const NUKES: [string, number[]] = ['Nukes', [93, 94, 95]]
const TEXT = ini([BUFFS, NUKES])
const bytesOf = (text: string): Buffer => Buffer.from(text, 'latin1')

// ---- pure rules ----

test('a character file name is one plain game file name; anything with a folder part is refused', () => {
  assert.equal(isCharacterFileName(INI), true)
  assert.equal(isCharacterFileName('UI_Drywrought_oggok.ini'), false)
  assert.equal(isCharacterFileName('../Drywrought_oggok_LO1.ini'), false)
  assert.equal(isCharacterFileName('a\\Drywrought_oggok_LO1.ini'), false)
  assert.equal(isCharacterFileName('C:Drywrought_oggok_LO1.ini'), false)
  assert.equal(isCharacterFileName(42), false)
})

test('a copy belongs to its file only, case folded, with no folder part', () => {
  assert.equal(isBackupOf(INI, ORIGINAL), true)
  assert.equal(isBackupOf(INI.toLowerCase(), LAST_1), true)
  assert.equal(isBackupOf('Other_oggok_LO1.ini', LAST_1), false)
  assert.equal(isBackupOf(INI, `../${LAST_1}`), false)
  assert.equal(isBackupOf(INI, INI), false)
})

test('copies list newest first, the first copy last; strangers are left out', () => {
  const names = [LAST_2, 'eqclient.ini', ORIGINAL, `Other_oggok_LO1.ini.companion-last-2026-11-23_000000.bak`, LAST_1]
  assert.deepEqual(
    backupsNewestFirst(INI, names).map((b) => b.name),
    [LAST_2, LAST_1, ORIGINAL]
  )
  assert.equal(newestBackup(INI, names), LAST_2)
  assert.equal(newestBackup(INI, [ORIGINAL]), ORIGINAL)
  assert.equal(newestBackup(INI, []), null)
  const [newest] = backupsNewestFirst(INI, names)
  assert.equal(backupLabel(newest), '2026-11-22 09:30:15')
  assert.equal(copyNameLabel(ORIGINAL), '2026-11-20 (first copy, always kept)')
  assert.equal(copyNameLabel('not-a-copy.txt'), 'not-a-copy.txt')
})

test('the first copy is made first and never pruned; dated copies past the cap go oldest first', () => {
  const at = new Date(2026, 10, 30, 14, 30, 15)
  assert.deepEqual(planSpellSetBackup(INI, [], at), {
    create: `${INI}.companion-original-2026-11-30.bak`,
    kind: 'original',
    removeAfter: []
  })
  const plan = planSpellSetBackup(INI, [ORIGINAL, LAST_1, LAST_2], at, 2)
  assert.equal(plan?.create, `${INI}.companion-last-2026-11-30_143015.bak`)
  assert.equal(plan?.kind, 'last')
  assert.deepEqual(plan?.removeAfter, [LAST_1])
  assert.deepEqual(planSpellSetBackup(INI, [ORIGINAL, LAST_1], at, 2)?.removeAfter, [])
  assert.equal(SPELL_SET_BACKUPS_KEPT >= 10, true)
})

test('two copies in one second: the one on disk stands', () => {
  const at = new Date(2026, 10, 21, 8, 0, 0)
  assert.equal(planSpellSetBackup(INI, [ORIGINAL, LAST_1], at), null)
})

test('a change is a change of the sets: other sections and line endings do not count', () => {
  assert.equal(setsChanged(TEXT, null), true)
  assert.equal(setsChanged(TEXT, TEXT), false)
  assert.equal(setsChanged(TEXT, ini([BUFFS, NUKES], 'Page2Button1Name=Other')), false)
  assert.equal(setsChanged(TEXT, TEXT.replaceAll('\r\n', '\n')), false)
  // Saved over: same name, other spells.
  assert.equal(setsChanged(TEXT, ini([BUFFS, ['Nukes', [93, 94, 96]]])), true)
  // Gem order is part of a set.
  assert.equal(setsChanged(TEXT, ini([BUFFS, ['Nukes', [94, 93, 95]]])), true)
  assert.equal(setsChanged(TEXT, ini([BUFFS])), true)
})

test('a copy against the file now: saved over, gone since, new since', () => {
  const now = parseSpellSets(ini([['Buffs', [158, 170, 99]], ['Heals', [12]]]))
  const copy = parseSpellSets(ini([BUFFS, NUKES]))
  assert.deepEqual(diffSets(now, copy), { changed: ['Buffs'], onlyInCopy: ['Nukes'], onlyNow: ['Heals'] })
  assert.deepEqual(diffSets(copy, copy), { changed: [], onlyInCopy: [], onlyNow: [] })
})

// ---- the disk half ----

function folder(t: TestContext): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'eqc-spellset-bak-')), 'spell-set-backups')
  t.after(() => rmSync(join(dir, '..'), { recursive: true, force: true }))
  return dir
}

function clock(...stamps: Date[]): () => Date {
  let i = 0
  return () => stamps[Math.min(i++, stamps.length - 1)]
}

test('the first read keeps the whole file byte for byte as the first copy, in a folder it makes', async (t) => {
  const dir = folder(t)
  const r = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT) }, { now: clock(new Date(2026, 10, 30, 9, 0, 0)) })
  assert.deepEqual(r, { done: 'made', name: `${INI}.companion-original-2026-11-30.bak`, kind: 'original', removed: [] })
  assert.deepEqual(readFileSync(join(dir, r.done === 'made' ? r.name : '')), bytesOf(TEXT))
})

test('unchanged sets make no copy; changed sets make a dated one; other edits do not', async (t) => {
  const dir = folder(t)
  const now = clock(new Date(2026, 10, 30, 9, 0, 0), new Date(2026, 10, 30, 9, 5, 0), new Date(2026, 10, 30, 9, 10, 0))
  await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT) }, { now })
  const same = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(ini([BUFFS, NUKES], 'Page2Button1Name=Other')) }, { now })
  assert.deepEqual(same, { done: 'unchanged', newest: `${INI}.companion-original-2026-11-30.bak` })
  const changed = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(ini([BUFFS, ['Nukes', [1, 2, 3]]])) }, { now })
  assert.equal(changed.done, 'made')
  assert.equal(readdirSync(dir).length, 2)
})

test('force keeps a copy even when nothing changed (a write-back backs up first)', async (t) => {
  const dir = folder(t)
  const now = clock(new Date(2026, 10, 30, 9, 0, 0), new Date(2026, 10, 30, 9, 0, 1))
  await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT) }, { now })
  const r = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT), force: true }, { now })
  assert.equal(r.done, 'made')
})

test('a file with no sets is not copied; a bad name is refused before any disk call', async (t) => {
  const dir = folder(t)
  const now = clock(new Date(2026, 10, 30))
  assert.deepEqual(await backUpSpellSets({ dir, file: INI, bytes: bytesOf('[Socials]\r\n') }, { now }), { done: 'no-sets' })
  const touched: string[] = []
  const spy: BackupIo = {
    mkdir: async (d) => void touched.push(d),
    list: async (d) => (touched.push(d), []),
    read: async (p) => (touched.push(p), Buffer.alloc(0)),
    createNew: async (p) => void touched.push(p),
    remove: async (p) => void touched.push(p)
  }
  const bad = await backUpSpellSets({ dir, file: '../../evil_x_LO1.ini', bytes: bytesOf(TEXT) }, { now, io: spy })
  assert.deepEqual(bad, { done: 'failed', reason: 'bad-request' })
  assert.deepEqual(touched, [])
})

test('the cap removes the oldest dated copies and never the first copy', async (t) => {
  const dir = folder(t)
  let minute = 0
  const now = (): Date => new Date(2026, 10, 30, 10, minute++, 0)
  for (let i = 0; i < 6; i++) {
    await backUpSpellSets({ dir, file: INI, bytes: bytesOf(ini([BUFFS, ['Nukes', [i + 1]]])) }, { now, kept: 3 })
  }
  const names = readdirSync(dir).sort()
  assert.equal(names.length, 4)
  assert.equal(names.filter((n) => n.includes('.companion-original-')).length, 1)
  assert.deepEqual(
    names.filter((n) => n.includes('.companion-last-')),
    [3, 4, 5].map((m) => `${INI}.companion-last-2026-11-30_10${String(m).padStart(2, '0')}00.bak`)
  )
})

test('a spared copy (a restore source) is not pruned past the cap, and no newer copy goes instead', async (t) => {
  const dir = folder(t)
  let minute = 0
  const now = (): Date => new Date(2026, 10, 30, 10, minute++, 0)
  const lastAt = (m: number): string => `${INI}.companion-last-2026-11-30_10${String(m).padStart(2, '0')}00.bak`
  for (let i = 0; i < 4; i++) {
    await backUpSpellSets({ dir, file: INI, bytes: bytesOf(ini([BUFFS, ['Nukes', [i + 1]]])) }, { now, kept: 3 })
  }
  // First copy at 10:00, dated 10:01 to 10:03. A forced copy sparing the oldest dated one (any case).
  const spared = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT), force: true, spare: lastAt(1).toUpperCase() }, { now, kept: 3 })
  assert.deepEqual(spared.done === 'made' && spared.removed, [])
  const dated = (): string[] => readdirSync(dir).filter((n) => n.includes('.companion-last-')).sort()
  assert.deepEqual(dated(), [1, 2, 3, 4].map(lastAt))
  // The next copy's prune brings the count back to the cap.
  await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT), force: true }, { now, kept: 3 })
  assert.deepEqual(dated(), [3, 4, 5].map(lastAt))
})

test('a copy that does not read back the same is removed and reported', async (t) => {
  const dir = folder(t)
  const io: BackupIo = { ...nodeBackupIo, read: async () => Buffer.from('torn') }
  const r = await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT) }, { now: clock(new Date(2026, 10, 30)), io })
  assert.deepEqual(r, { done: 'failed', reason: 'read-back-failed' })
  assert.deepEqual(readdirSync(dir), [])
})

test('the list gives each copy with its set count; one copy reads back byte for byte', async (t) => {
  const dir = folder(t)
  const now = clock(new Date(2026, 10, 30, 9, 0, 0), new Date(2026, 10, 30, 9, 5, 0))
  await backUpSpellSets({ dir, file: INI, bytes: bytesOf(TEXT) }, { now })
  const second = bytesOf(ini([BUFFS]))
  await backUpSpellSets({ dir, file: INI, bytes: second }, { now })
  writeFileSync(join(dir, 'Other_oggok_LO1.ini.companion-original-2026-11-30.bak'), TEXT, 'latin1')
  const list = await listSpellSetBackups(dir, INI)
  assert.deepEqual(
    list.entries.map((e) => [e.kind, e.setCount]),
    [
      ['last', 1],
      ['original', 2]
    ]
  )
  assert.deepEqual(await readSpellSetBackup(dir, INI, list.entries[0].name), second)
  // Another file's copy, a name not in the folder, a path: null.
  assert.equal(await readSpellSetBackup(dir, INI, 'Other_oggok_LO1.ini.companion-original-2026-11-30.bak'), null)
  assert.equal(await readSpellSetBackup(dir, INI, `${INI}.companion-last-2020-01-01_000000.bak`), null)
  assert.equal(await readSpellSetBackup(dir, INI, `..\\${list.entries[0].name}`), null)
})

test('no copies folder yet: an empty list, not an error', async (t) => {
  const dir = folder(t)
  assert.deepEqual((await listSpellSetBackups(dir, INI)).entries, [])
  assert.equal(await readSpellSetBackup(dir, INI, ORIGINAL), null)
})
