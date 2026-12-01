// THE SPELL SET EDITOR (fork #13 P2, beta): the working copy's edits, checks and review
// (src/shared/spellSetsEdit.ts), and the write into a character file (src/main/spellSetSend.ts) on
// a real folder under os.tmpdir(). Never the game's own folder: the test makes its own.

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { type GameFileIo, nodeGameFileIo, stampOf } from '../src/main/macros/gameFileSend'
import { readSentSets, restoreSpellSetCopy, sendSpellSets, type SpellSetWriteDeps } from '../src/main/spellSetSend'
import { backUpSpellSets } from '../src/main/spellSetBackups'
import {
  addSet,
  changeText,
  copySources,
  deleteSets,
  diffWorkingCopy,
  draftsOf,
  fillSet,
  freeSetName,
  moveGem,
  renameSet,
  setGem,
  setsToWrite,
  SPELL_SET_NAME_MAX,
  spellSetProblems,
  suggestedIds,
  suggestedSetName,
  restoreResultText,
  writeResultText
} from '../src/shared/spellSetsEdit'
import { parseSpellSets, SPELL_SET_SLOTS } from '../src/shared/spellSetsFile'
import { outsideSpellLoadouts } from '../src/shared/spellSetsWrite'
import { SPELL_SET_BACKUPS_KEPT } from '../src/shared/spellSetBackups'

const INI = 'Drywrought_oggok_LO1.ini'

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

const START = ini([
  ['Buffs', [158, 170]],
  ['Heals', [12, 13]]
])

test('edits: rename, delete, new with a free name, gem set, clear, move and fill', () => {
  let sets = draftsOf(parseSpellSets(START))
  assert.equal(sets[0].gems.length, 14)
  sets = renameSet(sets, 'slot:1', 'Buff set')
  sets = setGem(sets, 'slot:1', 2, 61)
  sets = setGem(sets, 'slot:1', 0, null)
  sets = moveGem(sets, 'slot:1', 2, 0)
  assert.deepEqual(sets[0].gems.slice(0, 3), [61, null, 170])
  sets = addSet(sets, 'Heals', [1, 2])
  assert.equal(sets[2].name, 'Heals (2)')
  assert.equal(sets[2].key, 'new:1')
  sets = fillSet(sets, 'new:1', [5, 6, 7])
  assert.deepEqual(sets[2].gems.slice(0, 4), [5, 6, 7, null])
  sets = deleteSets(sets, ['slot:2'])
  assert.deepEqual(
    sets.map((s) => s.name),
    ['Buff set', 'Heals (2)']
  )
  assert.equal(freeSetName(sets, 'heals (2)'), 'heals (2) (2)')
})

test('the review names removed, renamed and changed gems, and new sets', () => {
  const base = parseSpellSets(START)
  let sets = renameSet(draftsOf(base), 'slot:1', 'Buff set')
  sets = setGem(sets, 'slot:1', 1, null)
  sets = deleteSets(sets, ['slot:2'])
  sets = addSet(sets, 'Nukes', [93])
  const diff = diffWorkingCopy(base, sets)
  const names: Record<number, string> = { 158: 'Stamina', 170: 'Alacrity', 93: 'Burst of Flame' }
  const nameOf = (id: number): string => names[id] ?? `#${String(id)}`
  assert.deepEqual(
    diff.map((c) => changeText(c, nameOf)),
    ['Delete "Heals"', '"Buff set": rename "Buffs" to "Buff set"; gem 2: Alacrity -> empty', 'New "Nukes": Burst of Flame']
  )
  assert.deepEqual(diffWorkingCopy(base, draftsOf(base)), [])
})

test('problems: the 60 limit, empty, "=", line breaks, past Latin-1, too long, duplicates folded, bad gems', () => {
  const sixtyOne = Array.from({ length: 61 }, (_, i) => ({ name: `S${String(i)}`, gems: [] }))
  assert.deepEqual(spellSetProblems(sixtyOne).map((p) => p.kind), ['too-many'])
  const kinds = spellSetProblems([
    { name: ' ', gems: [] },
    { name: 'a=b', gems: [] },
    { name: 'two\nlines', gems: [] },
    { name: 'snow ☃', gems: [] },
    { name: 'x'.repeat(SPELL_SET_NAME_MAX + 1), gems: [] },
    { name: 'Buffs', gems: [] },
    { name: 'buffs ', gems: [] },
    { name: 'Gems', gems: [1.5] }
  ]).map((p) => p.kind)
  assert.deepEqual(kinds, ['empty-name', 'bad-character', 'bad-character', 'bad-character', 'too-long', 'duplicate', 'bad-gem'])
  assert.deepEqual(spellSetProblems([{ name: 'caf\xe9: buffs', gems: [158, null] }]), [])
})

test('the name limit is the longest set name measured in the owner files (15)', () => {
  assert.equal(SPELL_SET_NAME_MAX, 15)
  assert.deepEqual(spellSetProblems([{ name: 'WSHDSHM: Combat', gems: [] }]), [])
  const long = draftsOf(parseSpellSets(ini([['WSHDSHM: Combat', [1]]])))
  assert.equal(freeSetName(long, 'WSHDSHM: Combat'), 'WSHDSHM: Co (2)')
})

test('a longer name the game already wrote is kept; a new one that long is refused', () => {
  const name = 'A much longer set name'
  assert.deepEqual(spellSetProblems([{ name, gems: [] }], [name]), [])
  assert.deepEqual(spellSetProblems([{ name, gems: [] }]).map((p) => p.kind), ['too-long'])
  assert.deepEqual(spellSetProblems([{ name: `${name} 2`, gems: [] }], [name]).map((p) => p.kind), ['too-long'])
})

test('a set filled from the suggestion is named by class codes and kind, numbered when taken, within the limit', () => {
  let sets = draftsOf(parseSpellSets(START))
  assert.equal(suggestedSetName(sets, ['SHM'], 'buff'), 'SH:Buff')
  assert.equal(suggestedSetName(sets, ['WIZ'], 'damage'), 'WZ:Combat')
  assert.equal(suggestedSetName(sets, ['CLR'], 'heal'), 'CL:Heal')
  assert.equal(suggestedSetName(sets, ['SHM', 'ENC'], 'buff'), 'SH/EN:Buff')
  assert.equal(suggestedSetName(sets, [], 'heal'), 'Heal')
  sets = addSet(sets, suggestedSetName(sets, ['SHM'], 'buff'))
  assert.equal(suggestedSetName(sets, ['SHM'], 'buff'), 'SH:Buff 2')
  sets = addSet(sets, 'sh/en/wz:buff')
  sets = addSet(sets, suggestedSetName(sets, ['SHM', 'ENC', 'WIZ'], 'buff'))
  assert.equal(sets.at(-1)?.name, 'SH/EN/WZ:Buff 2')
  assert.ok(sets.every((s) => s.name.length <= SPELL_SET_NAME_MAX))
  assert.deepEqual(spellSetProblems(sets), [])
})

test('what the renderer sends is checked, and names are trimmed', () => {
  assert.equal(readSentSets('x'), null)
  assert.equal(readSentSets([{ name: 1, gems: [] }]), null)
  assert.equal(readSentSets([{ name: 'a', gems: ['1'] }]), null)
  assert.deepEqual(readSentSets([{ name: ' a ', gems: [1, null], slot: 2, key: 'k' }]), [{ name: 'a', gems: [1, null], slot: 2 }])
})

interface Folders {
  game: string
  copies: string
}

function folders(t: TestContext, text = START): Folders {
  const root = mkdtempSync(join(tmpdir(), 'eqc-spellset-send-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const game = join(root, 'game')
  const copies = join(root, 'copies')
  mkdirSync(game)
  writeFileSync(join(game, INI), Buffer.from(text, 'latin1'))
  return { game, copies }
}

function deps(f: Folders, running: boolean | 'unknown' = false): SpellSetWriteDeps {
  let tick = 0
  return {
    isGameRunning: () => (running === 'unknown' ? Promise.reject(new Error('cannot tell')) : Promise.resolve(running)),
    now: () => new Date(2026, 10, 30, 12, 0, tick++),
    backupDir: f.copies
  }
}

const gameBytes = (f: Folders): Buffer => readFileSync(join(f.game, INI))

test('send: written with the game closed, a copy kept first, only the section changed', async (t) => {
  const f = folders(t)
  const before = gameBytes(f)
  let sets = renameSet(draftsOf(parseSpellSets(START)), 'slot:2', 'All heals')
  sets = addSet(sets, 'Nukes', [93])
  const result = await sendSpellSets({ folder: f.game, file: INI, sets: setsToWrite(sets), expect: stampOf(before) }, deps(f))
  assert.equal(result.ok, true, JSON.stringify(result))
  const after = gameBytes(f).toString('latin1')
  assert.deepEqual(
    parseSpellSets(after).map((s) => [s.slot, s.name]),
    [
      [1, 'All heals'],
      [2, 'Buffs'],
      [3, 'Nukes']
    ]
  )
  assert.equal(outsideSpellLoadouts(after), outsideSpellLoadouts(START))
  const copies = readdirSync(f.copies)
  assert.equal(copies.length, 1)
  assert.ok(readFileSync(join(f.copies, copies[0])).equals(before))
  assert.equal(writeResultText(result), writeResultText({ ok: true, backup: '' }))
  assert.match(restoreResultText(result), /^Restored\. Quit EverQuest fully/)
  assert.match(writeResultText(result), /^Sent\. /)
  assert.ok(!readdirSync(f.game).some((n) => n.endsWith('.tmp')))
})

test('send refused: game running, cannot tell, file changed since loaded, bad sets, not a character file', async (t) => {
  const f = folders(t)
  const before = gameBytes(f)
  const req = { folder: f.game, file: INI, sets: setsToWrite(draftsOf(parseSpellSets(START))), expect: stampOf(before) }
  assert.deepEqual(await sendSpellSets(req, deps(f, true)), { ok: false, reason: 'game-running' })
  assert.deepEqual(await sendSpellSets(req, deps(f, 'unknown')), { ok: false, reason: 'game-unknown' })
  assert.deepEqual(await sendSpellSets({ ...req, expect: 'old' }, deps(f)), { ok: false, reason: 'changed-since-read' })
  const bad = await sendSpellSets({ ...req, sets: [{ name: 'a=b', gems: [] }] }, deps(f))
  assert.equal(bad.ok === false && bad.reason, 'unsavable')
  assert.deepEqual(await sendSpellSets({ ...req, file: '..\\x_y_LO1.ini' }, deps(f)), { ok: false, reason: 'not-a-character-file' })
  assert.ok(gameBytes(f).equals(before))
  assert.throws(() => readdirSync(f.copies))
})

test('restore: a copy puts its sets back, other sections as they are now, after a copy of the file now', async (t) => {
  const f = folders(t)
  const old = gameBytes(f)
  const made = await backUpSpellSets({ dir: f.copies, file: INI, bytes: old }, { now: () => new Date(2026, 10, 29, 9, 0, 0) })
  assert.equal(made.done, 'made')
  const name = made.done === 'made' ? made.name : ''
  const now = ini([['Saved over', [1]]], 'Page2Button1Name=Changed since')
  writeFileSync(join(f.game, INI), Buffer.from(now, 'latin1'))
  const expect = stampOf(gameBytes(f))
  const result = await restoreSpellSetCopy({ folder: f.game, file: INI, copy: name, expect }, deps(f))
  assert.equal(result.ok, true, JSON.stringify(result))
  const after = gameBytes(f).toString('latin1')
  assert.deepEqual(parseSpellSets(after), parseSpellSets(START))
  assert.ok(after.includes('Page2Button1Name=Changed since'))
  assert.equal(readdirSync(f.copies).length, 2)
  const again = await restoreSpellSetCopy({ folder: f.game, file: INI, copy: name, expect: stampOf(gameBytes(f)) }, deps(f))
  assert.deepEqual(again, { ok: false, reason: 'already-same' })
  const missing = await restoreSpellSetCopy({ folder: f.game, file: INI, copy: `${INI}.companion-last-2026-01-01_000000.bak`, expect }, deps(f))
  assert.deepEqual(missing, { ok: false, reason: 'no-backup' })
})

test('restore of the oldest dated copy at the cap: that copy is kept, also when the write is put back', async (t) => {
  // The first copy and SPELL_SET_BACKUPS_KEPT dated copies: the forced copy before the write puts
  // the oldest dated one past the cap. It is the one being restored, so it must survive.
  const seed = async (f: Folders): Promise<string> => {
    await backUpSpellSets({ dir: f.copies, file: INI, bytes: gameBytes(f) }, { now: () => new Date(2026, 10, 1, 9, 0, 0) })
    const dated: string[] = []
    for (let i = 0; i < SPELL_SET_BACKUPS_KEPT; i++) {
      const bytes = Buffer.from(ini([[`Copy ${String(i)}`, [i + 1]]]), 'latin1')
      const made = await backUpSpellSets({ dir: f.copies, file: INI, bytes, force: true }, { now: () => new Date(2026, 10, 2, 9, 0, i) })
      assert.equal(made.done, 'made')
      if (made.done === 'made') dated.push(made.name)
    }
    writeFileSync(join(f.game, INI), Buffer.from(ini([['Now', [99]]]), 'latin1'))
    return dated[0]
  }

  const f = folders(t)
  const oldest = await seed(f)
  const result = await restoreSpellSetCopy({ folder: f.game, file: INI, copy: oldest, expect: stampOf(gameBytes(f)) }, deps(f))
  assert.equal(result.ok, true, JSON.stringify(result))
  assert.deepEqual(parseSpellSets(gameBytes(f).toString('latin1')).map((s) => s.name), ['Copy 0'])
  assert.ok(readdirSync(f.copies).includes(oldest))
  assert.equal(readdirSync(f.copies).length, SPELL_SET_BACKUPS_KEPT + 2)

  // A read back that is wrong: the file is put back, and the copy still holds the sets.
  const g = folders(t)
  const source = await seed(g)
  const before = gameBytes(g)
  let replaced = 0
  const io: GameFileIo = {
    ...nodeGameFileIo,
    replace: async (path, bytes) => {
      replaced++
      await nodeGameFileIo.replace(path, bytes)
    },
    read: async (path) => {
      const bytes = await nodeGameFileIo.read(path)
      return replaced === 1 && path === join(g.game, INI) ? Buffer.from('garbled', 'latin1') : bytes
    }
  }
  const bad = await restoreSpellSetCopy({ folder: g.game, file: INI, copy: source, expect: stampOf(before) }, { ...deps(g), io })
  assert.equal(bad.ok === false && bad.reason, 'verify-failed')
  assert.ok(gameBytes(g).equals(before))
  assert.ok(readdirSync(g.copies).includes(source))
  assert.deepEqual(parseSpellSets(readFileSync(join(g.copies, source)).toString('latin1')).map((s) => s.name), ['Copy 0'])
})

test('copy sources: the other files first, then this file; suggested names become ids in order', () => {
  const sets = parseSpellSets(START)
  const mine = { file: INI, character: 'Drywrought', server: 'oggok', loadout: 1, mtimeMs: 0, sets }
  const other = { file: 'Kaltinril_oggok_LO1.ini', character: 'Kaltinril', server: 'oggok', loadout: 1, mtimeMs: 0, sets: sets.slice(0, 1) }
  assert.deepEqual(
    copySources([mine, other], INI).map((c) => c.label),
    ['Kaltinril (loadout 1): Buffs', 'This file: Buffs', 'This file: Heals']
  )
  // The loadout's classes, once the log names them, in place of its number (owner, 2026-11-30).
  assert.deepEqual(
    copySources([mine, { ...other, classes: ['SHD', 'DRU', 'SHM'] }], INI).map((c) => c.label)[0],
    'Kaltinril (SHD/DRU/SHM): Buffs'
  )
  assert.deepEqual(suggestedIds(['Stamina', 'Unknown', 'Alacrity'], { Stamina: 158, Alacrity: 170 }), { ids: [158, 170], missing: ['Unknown'] })
})
