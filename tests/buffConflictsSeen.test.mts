// THE LOCAL CONFLICT MAP (src/shared/buffConflictsSeen.ts, src/main/buffConflictsSeenFile.ts; fork #13).
// The owner, 2026-11-30, after the suggested Buff set put Infusion of Spirit beside Strength although
// the game refuses it: "make sure that the tool reads spell blocked messages and keeps a local
// conflict mapping".
//
// THE CLAIM UNDER TEST: the engine's whole-log (spell, blocker) pairs fold ranks to the base name and
// drop a spell blocked by itself; each log read is one bucket, replaced by the next read of the same
// log and never added to, other buckets kept, the map their sum; the file survives a round trip and a
// torn file is kept aside; and the solver splits a pair the exact client views call "stacks" when the
// map holds it, by line where both spells have one.

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { BuffConflictPair } from '../src/shared/buffConflicts'
import {
  emptySeenBlocks,
  enginePairsStamp,
  foldEnginePairs,
  poolSeenBlocks,
  seenConflicts,
  sourceKey,
  withEngineSnap,
  type SeenBlockPair
} from '../src/shared/buffConflictsSeen'
import { loadSeenBlocksFile, seenBlocksJson, SEEN_BLOCKS_FILE } from '../src/main/buffConflictsSeenFile'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'
import { stackView } from '../src/shared/spellStack'

const pair = (spell: string, blockedBy: string, count = 1, lastTs = 1): BuffConflictPair => ({ spell, blockedBy, count, lastTs })

test('ranks fold to the base name, pairs that fold together are summed, a spell blocked by itself is dropped', () => {
  const out = foldEnginePairs([
    pair('Strength VI', 'Harnessing of Spirit', 2, 10),
    pair('Strength', 'Harnessing of Spirit IV', 3, 20),
    pair('Rune IV', 'Rune', 1, 30),
    pair('Dexterous Aura', 'Dexterity', 4, 5)
  ])
  assert.deepEqual(out, [
    { spell: 'Strength', blocker: 'Harnessing of Spirit', count: 5, lastTs: 20 },
    { spell: 'Dexterous Aura', blocker: 'Dexterity', count: 4, lastTs: 5 }
  ])
})

test('one bucket per log read: the next read of the same log replaces it, another log is kept, the map sums them', () => {
  let file = emptySeenBlocks()
  file = withEngineSnap(file, 'eqlog_Drywrought_oggok.txt', { pairs: [pair('Strength', 'Harnessing of Spirit', 12, 100)], since: 1 }) ?? file
  file = withEngineSnap(file, 'eqlog_Malkil_oggok.txt', { pairs: [pair('Strength', 'Harnessing of Spirit', 3, 50)], since: 7 }) ?? file
  // The same log read again at the next launch: the engine re-counted it from byte 0.
  file = withEngineSnap(file, 'eqlog_Drywrought_oggok.txt', { pairs: [pair('Strength', 'Harnessing of Spirit', 15, 200)], since: 1 }) ?? file
  assert.deepEqual(file.sources.map((s) => s.key).sort(), [sourceKey('eqlog_Drywrought_oggok.txt', 1), sourceKey('eqlog_Malkil_oggok.txt', 7)].sort())
  assert.deepEqual(poolSeenBlocks(file), [{ spell: 'Strength', blocker: 'Harnessing of Spirit', count: 18, lastTs: 200 }])
  // The log archived: its first line changed, so the fresh log is a new bucket and the old one stays.
  file = withEngineSnap(file, 'eqlog_Drywrought_oggok.txt', { pairs: [pair('Strength', 'Harnessing of Spirit', 1, 300)], since: 250 }) ?? file
  assert.equal(poolSeenBlocks(file)[0].count, 19)
})

test('a snapshot with nothing to file changes nothing', () => {
  const file = emptySeenBlocks()
  assert.equal(withEngineSnap(file, 'x.txt', undefined), null)
  assert.equal(withEngineSnap(file, 'x.txt', { pairs: [] }), null, 'no first line read yet')
  assert.equal(withEngineSnap(file, 'x.txt', { since: 1 }), null, 'an engine built before the pairs')
})

test('the file survives a round trip, a missing file is empty, a torn one is kept aside', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seen-blocks-'))
  try {
    const path = join(dir, SEEN_BLOCKS_FILE)
    assert.deepEqual(loadSeenBlocksFile(path).file, emptySeenBlocks())
    const file = withEngineSnap(emptySeenBlocks(), 'eqlog_a_b.txt', { pairs: [pair('Strength', 'Harnessing of Spirit', 2, 9)], since: 3 })
    assert.ok(file !== null)
    writeFileSync(path, seenBlocksJson(file))
    assert.deepEqual(loadSeenBlocksFile(path).file, file)
    writeFileSync(path, '{"version":1,"sources":[{"key":"a","pa')
    const torn = loadSeenBlocksFile(path)
    assert.deepEqual(torn.file, emptySeenBlocks())
    assert.ok(torn.notice !== undefined)
    assert.equal(existsSync(path), false, 'moved aside, never saved over')
    assert.ok(readFileSync(join(dir, 'buff-conflicts-seen.corrupt.json'), 'utf8').startsWith('{"version":1'))
    writeFileSync(path, JSON.stringify({ version: 99, sources: [] }))
    assert.deepEqual(loadSeenBlocksFile(path).file, emptySeenBlocks(), 'another version reads as empty')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

const REAL = buildLevelUnlocks()
const seen = (pairs: SeenBlockPair[]) => seenConflicts(pairs, REAL.spells)
const p = (spell: string, blocker: string): SeenBlockPair => ({ spell, blocker, count: 1, lastTs: 1 })

test('a pair between two rungs makes their two lines conflict; without lines it matches by name', () => {
  const map = seen([p('Strength', 'Harnessing of Spirit'), p('Spirit of Bih`Li', 'Wolf Form'), p('Journeyman Boots', 'Spirit of Bih`Li')])
  const strength = { name: 'Strength', line: 'Strength line (primary)' }
  const infusion = { name: 'Infusion of Spirit', line: 'Spirit combination line (Infusion / Harnessing of Spirit)' }
  const furious = { name: 'Furious Strength', line: 'Strength line (primary)' }
  assert.equal(map.has(infusion, furious), true, 'the newer rung of each line')
  assert.equal(map.has(strength, infusion), true)
  assert.equal(map.has({ name: 'Strength VI' }, { name: 'Harnessing of Spirit' }), true, 'by name, rank folded')
  assert.equal(map.has({ name: 'Spirit of Bih`Li' }, { name: 'Journeyman Boots' }), true, 'no line: by name, either way round')
  assert.equal(map.has(infusion, { name: 'Agility', line: 'Agility line (primary)' }), false)
  // With a client view for both rungs, a pair names only the rungs it was seen between: Infusion of
  // Spirit stacks with Strength (owner's log 2026-11-22) though Harnessing of Spirit blocks it.
  assert.equal(map.has(strength, infusion, true), false, 'exact: not by line')
  assert.equal(map.has(strength, { name: 'Harnessing of Spirit', line: infusion.line }, true), true, 'exact: by name')
})

test('the solver splits a pair the exact client views call "stacks" when the map holds it', () => {
  // Every spell carries a view with no effect slots: the exact engine calls every pair a stack. Each
  // lasts an hour at 50 (formula 3, 600 ticks): the Buff set keeps only buffs of 20 minutes or more.
  const views = new Map(REAL.spells.map((s, i) => [s.name, stackView({ id: i + 1, name: s.name, goodEffect: true, targetType: 5, durationFormula: 3, durationValue: 600, slots: [] })]))
  const names = (q: object): string[] => suggestSpellSet(REAL, ['WAR', 'SHM', 'MNK'] as never, 50, { kind: 'buff', views, ...q }).gems.map((g) => g.name)
  const without = names({})
  assert.ok(without.includes('Agility') && without.includes('Spirit of Bih`Li'), without.join(', '))
  // Seen: Spirit of Bih`Li blocked by Agility (made up for the test: no shipped rule says so).
  const withMap = names({ seen: seen([p('Spirit of Bih`Li', 'Agility')]) })
  assert.ok(!(withMap.includes('Agility') && withMap.includes('Spirit of Bih`Li')), withMap.join(', '))
})

test('the stamp the Spells views re-ask on moves with every counted line', () => {
  assert.equal(enginePairsStamp(undefined), 0)
  assert.equal(enginePairsStamp([pair('Strength', 'Harnessing of Spirit', 2), pair('Health', 'Stamina', 3)]), 5)
})
