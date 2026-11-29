// The last few pulls of the two community guides (src/shared/guideVersions.ts, owner 2026-11-28:
// "keep the last 3 guide versions"): the pure rules, the pull script's copy and pruning
// (scripts/community/guides/history.ts) in a temp folder, and the committed history folder.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import guidesJson from '../src/main/data/tradeskillGuides.json' with { type: 'json' }
import { archiveOutgoing, historyDates, pruneHistory } from '../scripts/community/guides/history'
import type { TradeskillGuidesFile } from '../src/shared/guideData'
import {
  GUIDE_HISTORY_DIR,
  GUIDE_VERSIONS_KEPT,
  asGuideVersion,
  guideVersionText,
  historyDateOf,
  newestFirst,
  olderDropped,
  olderKept,
  pulledDate
} from '../src/shared/guideVersions'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const made: string[] = []
function temp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'guide-history-'))
  made.push(dir)
  return dir
}
test.after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

test('three versions: the newest and the two older pulls named by their pull dates', () => {
  assert.equal(GUIDE_VERSIONS_KEPT, 3)
  assert.equal(historyDateOf('../data/guideHistory/2026-11-20.json'), '2026-11-20')
  assert.equal(historyDateOf('C:\\x\\guideHistory\\2026-11-20.json'), '2026-11-20')
  assert.equal(historyDateOf('../data/guideHistory/notes.json'), null)
  assert.equal(historyDateOf('2026-11-20.json.bak'), null)
  assert.equal(pulledDate('2026-11-28T23:30:24.256Z'), '2026-11-28')
  assert.deepEqual(newestFirst(['2026-11-20', '2026-11-28', '2026-11-20']), ['2026-11-28', '2026-11-20'])
  assert.deepEqual(olderKept(['2026-10-01', '2026-11-20', '2026-11-01']), ['2026-11-20', '2026-11-01'])
  assert.deepEqual(olderDropped(['2026-10-01', '2026-11-20', '2026-11-01']), ['2026-10-01'])
})

test('a stored pick reads as a date the app holds, or the newest', () => {
  assert.equal(asGuideVersion('2026-11-20', ['2026-11-20']), '2026-11-20')
  assert.equal(asGuideVersion('2026-10-01', ['2026-11-20']), null, 'a pull no longer kept reads as the newest')
  assert.equal(asGuideVersion(null, ['2026-11-20']), null)
  assert.equal(guideVersionText('2026-11-28', true), '2026-11-28 (newest)')
  assert.equal(guideVersionText('2026-11-20', false), '2026-11-20')
})

const dataFile = (pulledAt: string): string => `${JSON.stringify({ about: 'x', leveling: { pulledAt }, recipes: { pulledAt } }, null, 2)}\n`

test('a pull that replaces the data file keeps the outgoing one byte for byte under its date; the same date keeps nothing', () => {
  const dir = temp()
  const data = join(dir, 'tradeskillGuides.json')
  const history = join(dir, 'guideHistory')
  assert.equal(archiveOutgoing(data, history, '2026-11-21T00:00:00.000Z'), undefined, 'no data file yet')
  writeFileSync(data, dataFile('2026-11-20T18:45:13.000Z'))
  const kept = archiveOutgoing(data, history, '2026-11-28T23:30:24.256Z')
  assert.equal(kept, join(history, '2026-11-20.json'))
  assert.equal(readFileSync(kept, 'utf8'), readFileSync(data, 'utf8'))
  writeFileSync(data, dataFile('2026-11-28T09:00:00.000Z'))
  assert.equal(archiveOutgoing(data, history, '2026-11-28T23:30:24.256Z'), undefined, 'a second pull the same day replaces the first')
  writeFileSync(data, 'not json')
  assert.equal(archiveOutgoing(data, history, '2026-11-29T00:00:00.000Z'), undefined, 'a file with no date is not kept')
  assert.deepEqual(historyDates(history), ['2026-11-20'])
})

test('past the limit the oldest pulls are deleted; any other file in the folder is left alone', () => {
  const history = join(temp(), 'guideHistory')
  assert.deepEqual(pruneHistory(history), [], 'no folder, nothing to do')
  mkdirSync(history)
  for (const date of ['2026-11-01', '2026-11-20', '2026-10-15', '2026-11-10']) writeFileSync(join(history, `${date}.json`), dataFile(`${date}T00:00:00.000Z`))
  writeFileSync(join(history, 'README.txt'), 'x')
  assert.deepEqual(pruneHistory(history), [join(history, '2026-11-01.json'), join(history, '2026-10-15.json')])
  assert.deepEqual(readdirSync(history).sort(), ['2026-11-10.json', '2026-11-20.json', 'README.txt'])
})

// ---- the committed history ----------------------------------------------------------------------

const newest = guidesJson as unknown as TradeskillGuidesFile

test('the committed history: at most two older pulls, each named by its own pull date and older than the newest', () => {
  const dir = join(ROOT, GUIDE_HISTORY_DIR)
  assert.ok(existsSync(dir), `${GUIDE_HISTORY_DIR} is committed`)
  const files = readdirSync(dir)
  assert.ok(files.length >= 1, 'seeded with the pull before 2026-11-28')
  assert.ok(files.length <= GUIDE_VERSIONS_KEPT - 1, `${String(files.length)} older pulls; the pull script keeps ${String(GUIDE_VERSIONS_KEPT - 1)}`)
  for (const name of files) {
    const date = historyDateOf(name)
    assert.ok(date !== null, `${name} is named by a pull date`)
    const file = JSON.parse(readFileSync(join(dir, name), 'utf8')) as TradeskillGuidesFile
    assert.equal(pulledDate(file.leveling.pulledAt), date, `${name} holds the pull of its own date`)
    assert.ok(date < pulledDate(newest.leveling.pulledAt), `${name} is older than the newest pull`)
    // The same shape as the newest, so the app reads it with the same code.
    assert.equal(file.leveling.id, newest.leveling.id)
    assert.equal(file.recipes.id, newest.recipes.id)
    assert.ok(Object.keys(file.leveling.tradeskills).length > 0)
    assert.ok(Object.keys(file.recipes.tradeskills).length > 0)
  }
})
