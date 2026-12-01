// WHICH CLASSES A CHARACTER FILE'S LOADOUT HOLDS (src/shared/spellSetLoadoutClasses.ts and the log
// reader src/main/selfWhoLog.ts; fork #13). Owner, 2026-11-30: "instead of loadout # can we put the
// class combo in 3 letters (WAR/SHM/MNK)".
//
// The log lines are written here in the shapes the owner's log prints (a self `/who` row, a level
// ding), not copied from it; the times mirror the owner's two loadout files (2026-11-27 and -30).

import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { characterLogPath, loadoutMarksInLog } from '../src/main/selfWhoLog'
import { CLASS_ROW_MAX_GAP_MS, loadoutClasses, loadoutMarks, loadoutTag, type LoadoutMarks } from '../src/shared/spellSetLoadoutClasses'
import { parseEqTimestamp } from '../src/shared/spellKey'

const at = (stamp: string): number => parseEqTimestamp(stamp)
const who = (stamp: string, level: number, classes: string, name = 'Drywrought'): string =>
  `[${stamp}] [${String(level)} ${classes}] ${name} (Iksar) <Neon Knights> ZONE: New Sebilis Expedition (newsebexp)  `

const LOG = [
  '[Fri Nov 27 20:35:31 2026] Welcome to EverQuest Legends!',
  '[Fri Nov 27 20:38:20 2026] Players in EverQuest Legends:',
  '[Fri Nov 27 20:38:20 2026] ---------------------------',
  who('Fri Nov 27 20:38:20 2026', 9, 'WAR/CLR/MNK'),
  who('Fri Nov 27 20:38:21 2026', 50, 'SHD/DRU/SHM', 'Copp'),
  '[Fri Nov 27 20:38:22 2026] [ANONYMOUS] Drywrought  <Neon Knights>',
  '[Sat Nov 28 17:33:02 2026] You have gained a level! Welcome to level 38!',
  who('Mon Nov 30 19:38:27 2026', 50, 'WAR/MNK/SHM'),
  ''
].join('\r\n')

test('marks: the character\'s own /who rows (classes in row order, level) and the level dings; strangers and ANONYMOUS skipped', () => {
  const marks = loadoutMarks(LOG, 'Drywrought')
  assert.deepEqual(
    marks.rows.map((r) => `${String(r.level)} ${r.classes.join('/')}`),
    ['9 WAR/CLR/MNK', '50 WAR/MNK/SHM']
  )
  assert.equal(marks.rows[0].ts, at('Fri Nov 27 20:38:20 2026'))
  assert.deepEqual(marks.dings, [{ ts: at('Sat Nov 28 17:33:02 2026'), level: 38 }])
  assert.deepEqual(loadoutMarks(LOG, 'Dry').rows, [], 'a name that is only the start of the character\'s is not the character')
  assert.equal(loadoutMarks(`[Mon Nov 30 19:00:00 2026] AFK [50 WAR/MNK/SHM] Drywrought (Iksar)`, 'Drywrought').rows.length, 1)
})

test('the owner\'s two files: each takes the row just before its last write', () => {
  const marks = loadoutMarks(LOG, 'Drywrought')
  const found = loadoutClasses(
    [
      { loadout: 1, writtenMs: at('Mon Nov 30 19:40:30 2026') },
      { loadout: 4, writtenMs: at('Fri Nov 27 20:41:15 2026') }
    ],
    marks
  )
  assert.deepEqual(found.get(1), { classes: ['WAR', 'MNK', 'SHM'], seenAt: at('Mon Nov 30 19:38:27 2026') })
  assert.deepEqual(found.get(4), { classes: ['WAR', 'CLR', 'MNK'], seenAt: at('Fri Nov 27 20:38:20 2026') })
})

test('no row before the write, or one too far back, names nothing', () => {
  const marks: LoadoutMarks = { rows: [{ ts: 10_000_000, level: 50, classes: ['WAR', 'MNK', 'SHM'] }], dings: [] }
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: 5_000_000 }], marks).size, 0)
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: 10_000_000 + CLASS_ROW_MAX_GAP_MS + 1 }], marks).size, 0)
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: 10_000_000 + CLASS_ROW_MAX_GAP_MS }], marks).size, 1)
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: 10_000_500 }], marks).size, 1, 'a write inside the row\'s own second is after it')
})

test('a swap between the row and the write names nothing: another loadout written, or a ding at or below the row\'s level', () => {
  const row = { ts: 1_000_000, level: 50, classes: ['WAR', 'MNK', 'SHM'] as const }
  const marks = (dings: { ts: number; level: number }[]): LoadoutMarks => ({ rows: [{ ...row, classes: [...row.classes] }], dings })
  const later = 1_000_000 + 60 * 60 * 1000
  const otherWritten = loadoutClasses(
    [
      { loadout: 1, writtenMs: later },
      { loadout: 4, writtenMs: 1_000_000 + 30 * 60 * 1000 }
    ],
    marks([])
  )
  assert.equal(otherWritten.has(1), false, 'loadout 4 written after the row proves a swap before loadout 1\'s write')
  assert.equal(otherWritten.has(4), true, 'loadout 4 itself still takes the row: nothing else was written in between')
  // Owner's log, 2026-11-29: a 50 WAR/MNK/SHM row at 18:33, then "Welcome to level 2!" at 19:25.
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: later }], marks([{ ts: 1_000_000 + 1000, level: 2 }])).size, 0)
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: later }], marks([{ ts: 1_000_000 + 1000, level: 50 }])).size, 0)
  const lowRow: LoadoutMarks = { rows: [{ ts: 1_000_000, level: 20, classes: ['WAR', 'CLR'] }], dings: [{ ts: 1_000_000 + 1000, level: 21 }] }
  assert.equal(loadoutClasses([{ loadout: 1, writtenMs: later }], lowRow).get(1)?.classes.join('/'), 'WAR/CLR', 'a ding above the row is the same loadout levelling')
})

test('the tag: the classes when known, else the loadout number', () => {
  assert.equal(loadoutTag({ loadout: 1, classes: ['WAR', 'MNK', 'SHM'] }), 'WAR/MNK/SHM')
  assert.equal(loadoutTag({ loadout: 4 }), 'loadout 4')
  assert.equal(loadoutTag({ loadout: 2, classes: [] }), 'loadout 2')
})

test('the log reader: the log found case folded, read whole once, then only what was added; a shorter log read again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-selfwho-'))
  try {
    const path = join(dir, 'eqlog_Drywrought_oggok.txt')
    writeFileSync(path, LOG, 'latin1')
    assert.equal(await characterLogPath(dir, 'drywrought', 'OGGOK'), path)
    assert.equal(await characterLogPath(dir, 'Kaltinril', 'freeport'), null)
    assert.equal(await characterLogPath(join(dir, 'missing'), 'Drywrought', 'oggok'), null)
    assert.equal((await loadoutMarksInLog(path, 'Drywrought')).rows.length, 2)
    // A line half written when read is picked up whole on the next read.
    appendFileSync(path, who('Mon Nov 30 20:00:00 2026', 50, 'WAR/MNK/SHM').slice(0, 30), 'latin1')
    assert.equal((await loadoutMarksInLog(path, 'Drywrought')).rows.length, 2)
    appendFileSync(path, who('Mon Nov 30 20:00:00 2026', 50, 'WAR/MNK/SHM').slice(30) + '\r\n', 'latin1')
    const grown = await loadoutMarksInLog(path, 'Drywrought')
    assert.equal(grown.rows.length, 3)
    assert.equal(grown.rows[2].ts, at('Mon Nov 30 20:00:00 2026'))
    writeFileSync(path, who('Tue Dec 01 10:00:00 2026', 50, 'WAR/MNK/SHM') + '\r\n', 'latin1')
    assert.deepEqual((await loadoutMarksInLog(path, 'Drywrought')).rows.map((r) => r.ts), [at('Tue Dec 01 10:00:00 2026')])
    assert.deepEqual(await loadoutMarksInLog(join(dir, 'gone.txt'), 'Drywrought'), { rows: [], dings: [] })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
