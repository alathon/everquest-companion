// gapsSavedFile.test.mts — the Gaps save writes only what changed (2026-12-05, gaps-save-diet-1205):
// src/shared/statePatch.ts (the patch) and src/main/gapsSavedFile.ts (the file, its journal, the
// writer and the reader). Every save must read back exactly as it was handed in, after any crash.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { applyPatch, diffState, indexState, indexText, NESTED_MIN, type StateIndex } from '../src/shared/statePatch'
import { GAP_SOURCE_MODULES, SAVED_GAPS_VERSION, SAVED_ROWS, type SavedGaps } from '../src/shared/gapsAllCharacters'
import { JOURNAL_SHARE, nodeSavedFileIo, readSavedGapsFile, replaySavedJournal, savedGapsMark, savedGapsWriter, savedText, type SavedFileIo } from '../src/main/gapsSavedFile'
import { journalPath } from '../src/main/dataServer/stateJournal'
import { savedRareCons } from '../src/main/rareSpawnCons'

// ------------------------------------------------------------------------------------- the patch

/** A small seeded random source, so a failure names its seed. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/** Patch `a` into `b` from `a`'s index and apply it to a parse of `a`: it must give `b`'s exact text. */
function roundTrip(a: unknown, b: unknown, label = ''): { patch: unknown; index: StateIndex } {
  const { patch, index } = diffState(indexState(a), b)
  const text = JSON.stringify(b)
  if (patch === null) assert.equal(JSON.stringify(a), text, `${label}: no patch, so no change`)
  else assert.equal(JSON.stringify(applyPatch(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(patch)))), text, label)
  assert.equal(indexText(index), text, `${label}: the index rebuilds the text`)
  return { patch, index }
}

test('an index rebuilds JSON.stringify byte for byte, keys left out the same way', () => {
  const states = [[], {}, 5, 'x', null, [1, { a: [2, 3] }], { b: 1, a: [{ x: 1 }], u: undefined, '2': 'int key first', n: { k: 'v', gone: undefined } }, [undefined, () => 1]]
  for (const s of states) assert.equal(indexText(indexState(s)), JSON.stringify(s))
})

test('a list that only grew is one run and the new items', () => {
  const a = [{ i: 1 }, { i: 2 }, { i: 3 }]
  const { patch } = roundTrip(a, [...a, { i: 4 }, { i: 5 }])
  assert.deepEqual(patch, { a: [[0, 3], { v: { i: 4 } }, { v: { i: 5 } }] })
})

test('an item changed in place, inserted in order, or gone keeps the runs around it', () => {
  const a = Array.from({ length: 50 }, (_, i) => ({ mob: `m${String(i).padStart(2, '0')}`, n: i }))
  const changed = a.map((r, i) => (i === 20 ? { ...r, n: 999 } : r))
  assert.deepEqual(roundTrip(a, changed).patch, { a: [[0, 20], { v: { mob: 'm20', n: 999 } }, [21, 29]] })
  const inserted = [...a.slice(0, 10), { mob: 'm09b', n: 0 }, ...a.slice(10)]
  assert.deepEqual(roundTrip(a, inserted).patch, { a: [[0, 10], { v: { mob: 'm09b', n: 0 } }, [10, 40]] })
  const gone = [...a.slice(0, 30), ...a.slice(31)]
  assert.deepEqual(roundTrip(a, gone).patch, { a: [[0, 30], [31, 19]] })
  roundTrip(a, [...a].reverse(), 'reversed')
})

test('an object part keeps its key order, and its new, changed and gone keys', () => {
  const a = { v: 1, mobs: { 'a bat': { n: 1 }, 'a rat': { n: 2 }, 'a wolf': { n: 3 } } }
  roundTrip(a, { v: 1, mobs: { 'a bat': { n: 1 }, 'a cat': { n: 9 }, 'a rat': { n: 5 } } })
  roundTrip(a, { mobs: a.mobs, v: 2 }, 'top-level keys reordered')
  roundTrip(a, { v: 1, mobs: a.mobs, extra: [1] }, 'a top-level key added')
  roundTrip(a, { mobs: a.mobs }, 'a top-level key gone')
  roundTrip(a, { v: [1], mobs: [] }, 'kinds changed')
  roundTrip(a, [1, 2], 'state kind changed')
  assert.equal(roundTrip(a, JSON.parse(JSON.stringify(a))).patch, null)
})

test('a large changed item is patched against the one it replaces, found even when the list reordered', () => {
  const steps = (n: number, bump: number): unknown[] => Array.from({ length: n }, (_, i) => ({ id: `kill:mob ${i}`, count: i === 3 ? bump : i, at: '2026-12-05 10:00:00', zone: 'New Sebilis Expedition 4 (Refined)' }))
  const thread = (id: string, bump: number, endMs: number) => ({ endMs, id, steps: steps(40, bump) })
  const a = { questThreads: [thread('a', 1, 100), thread('b', 1, 90), { endMs: 80, id: 'c', steps: [] }] }
  assert.ok(JSON.stringify(a.questThreads[0]).length >= NESTED_MIN)
  // Thread b moves to the front with one step counted again.
  const b = { questThreads: [thread('b', 2, 110), thread('a', 1, 100), a.questThreads[2]] }
  const { patch } = roundTrip(a, b)
  const text = JSON.stringify(patch)
  assert.ok(text.length < 600, `a small patch, not the 4 KB thread: ${text.length}`)
  assert.match(text, /"d":\[1,/)
})

/** One random state and the edits a save can see between two looks, from a seeded source. */
function editor(r: () => number) {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
  const item = (): unknown => (r() < 0.1 ? { big: 'x'.repeat(NESTED_MIN), n: Math.floor(r() * 3), list: [1, 2, Math.floor(r() * 3)] } : { k: pick(['a', 'b', 'c', 'd']), n: Math.floor(r() * 4) })
  const last = (list: unknown[]): number => Math.min(Math.floor(r() * (list.length + 1)), list.length - 1)
  type Edit = (next: Record<string, unknown>, list: unknown[], map: Record<string, unknown>) => void
  const edits: Edit[] = [
    (_n, list) => list.splice(Math.floor(r() * (list.length + 1)), 0, item()),
    (_n, list) => list.length > 0 && list.splice(last(list), 1),
    (_n, list) => list.length > 0 && (list[last(list)] = item()),
    (_n, list) => list.reverse(),
    (_n, _l, map) => (map[pick(['x', 'y', 'z', 'w'])] = item()),
    (_n, _l, map) => Reflect.deleteProperty(map, pick(['x', 'y', 'z', 'w'])),
    (next) => (next.s = pick(['one', 'two', 3, null])),
    (next) => (next[pick(['extra', 'more'])] = item()),
    (next) => Reflect.deleteProperty(next, pick(['extra', 'more']))
  ]
  return {
    first: (): Record<string, unknown> => ({ list: Array.from({ length: 20 }, item), map: { x: item(), y: item() }, s: 'one' }),
    /** The state after one to four random edits. */
    edited: (state: Record<string, unknown>): Record<string, unknown> => {
      const next = JSON.parse(JSON.stringify(state)) as Record<string, unknown>
      const n = 1 + Math.floor(r() * 4)
      for (let e = 0; e < n; e++) pick(edits)(next, next.list as unknown[], next.map as Record<string, unknown>)
      return next
    }
  }
}

test('random lists, objects and edits always round-trip', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const ed = editor(rng(seed))
    let state = ed.first()
    let index = indexState(state)
    let disk: unknown = JSON.parse(JSON.stringify(state))
    for (let step = 0; step < 60; step++) {
      const next = ed.edited(state)
      const { patch, index: ix } = diffState(index, next)
      if (patch !== null) disk = applyPatch(disk, JSON.parse(JSON.stringify(patch)))
      assert.equal(JSON.stringify(disk), JSON.stringify(next), `seed ${seed} step ${step}`)
      index = ix
      state = next
    }
  }
})

test('a patch that does not fit is refused whole', () => {
  const a = [{ i: 1 }, { i: 2 }]
  assert.throws(() => applyPatch(a, { a: [[0, 3]] }), /range/)
  assert.throws(() => applyPatch(a, { a: [[5, 1]] }), /range/)
  assert.throws(() => applyPatch(a, { a: [{ x: 1 }] }), /piece/)
  assert.throws(() => applyPatch(a, { e: [] }), /not an object/)
  assert.throws(() => applyPatch({ a: 1 }, { o: { b: { '=': 2 } } }), /key not held|not kept/)
  assert.throws(() => applyPatch({ a: 1 }, { e: [{ v: ['a', 1] }, { v: ['a', 2] }] }), /entry/)
  assert.deepEqual(a, [{ i: 1 }, { i: 2 }], 'the old value is never changed')
})

// ------------------------------------------------------------------------- the file and journal

const LOG = { headBytes: 65536, headSha256: 'ab'.repeat(32), firstStamp: '2026-11-20 20:25:03' }

/** A save shaped like the engine's: a loot list, gaps parts, kills by mob. */
function saveAt(n: number, id = 'kaltinril_oggok'): SavedGaps {
  const loot = Array.from({ length: 300 + n }, (_, i) => ({ disposition: 'sold', item: `Item ${i}`, source: 'a rat', ts: 1_000 + i }))
  const rows = Array.from({ length: 30 }, (_, i) => ({ name: `Row ${i}`, count: i < n ? i + n : i }))
  const mobs = Object.fromEntries(Array.from({ length: 10 + (n % 3) }, (_, i) => [`mob ${i}`, { count: i === n % 10 ? n : i, display: `Mob ${i}` }]))
  return {
    v: SAVED_GAPS_VERSION,
    character: id,
    name: id.split('_')[0],
    server: 'oggok',
    savedAt: new Date(1_800_000_000_000 + n * 600_000).toISOString(),
    log: LOG,
    modules: { gaps: { seq: 100 + n, state: { character: 'K', rows, seen: { item: n } } }, loot: { seq: 100 + n, state: loot }, kills: { seq: 100 + n, state: { mobs, v: 1 } } },
    rows: SAVED_ROWS
  }
}

const tmp = (): string => mkdtempSync(join(tmpdir(), 'gaps-saved-'))
const fileOf = (dir: string, id = 'kaltinril_oggok'): string => join(dir, `${id}.json`)
const same = (a: unknown, b: unknown, msg?: string): void => assert.equal(JSON.stringify(a), JSON.stringify(b), msg)

test('the file is JSON.stringify of the save, built from the indexes', () => {
  const s = saveAt(3)
  const index = Object.fromEntries(GAP_SOURCE_MODULES.map((m) => [m, indexState(s.modules[m].state)])) as Record<(typeof GAP_SOURCE_MODULES)[number], StateIndex>
  assert.equal(savedText(s, index), JSON.stringify(s))
  const { rows: _rows, ...noRows } = s
  assert.equal(savedText(noRows, index), JSON.stringify(noRows))
})

test('the first save is whole, later saves are journal records, and every read is the last save', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  assert.equal(await w.write(saveAt(0)), 'whole')
  assert.equal(readFileSync(fileOf(dir), 'utf8'), JSON.stringify(saveAt(0)), 'the file in the format every reader and older build reads')
  assert.equal(existsSync(journalPath(fileOf(dir))), false)
  for (let n = 1; n <= 5; n++) {
    assert.equal(await w.write(saveAt(n)), 'journal')
    same(await readSavedGapsFile(fileOf(dir)), saveAt(n), `after save ${n}`)
  }
  const journal = readFileSync(journalPath(fileOf(dir)), 'utf8')
  assert.equal(journal.split('\n').length, 7, 'header, five records, end')
  assert.ok(journal.length < JSON.stringify(saveAt(5)).length, 'five records are less than one whole write')
  assert.equal(readFileSync(fileOf(dir), 'utf8'), JSON.stringify(saveAt(0)), 'the file itself is untouched')
})

test('the journal is folded in once it would pass the share of the file', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir, nodeSavedFileIo, 0.1)
  const how: string[] = []
  for (let n = 0; n < 12; n++) how.push(await w.write(saveAt(n)))
  assert.equal(how[0], 'whole')
  assert.ok(how.slice(1).includes('whole'), how.join(','))
  assert.ok(how.includes('journal'), how.join(','))
  same(await readSavedGapsFile(fileOf(dir)), saveAt(11))
  assert.equal(JOURNAL_SHARE, 0.5)
})

test('a switch writes the next character whole; each reads back on its own', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  await w.write(saveAt(0, 'a_oggok'))
  await w.write(saveAt(1, 'a_oggok'))
  assert.equal(await w.write(saveAt(2, 'b_oggok')), 'whole')
  assert.equal(await w.write(saveAt(3, 'b_oggok')), 'journal')
  same(await readSavedGapsFile(fileOf(dir, 'a_oggok')), saveAt(1, 'a_oggok'))
  same(await readSavedGapsFile(fileOf(dir, 'b_oggok')), saveAt(3, 'b_oggok'))
  // Back to the first: its journal is folded in by a whole write.
  assert.equal(await w.write(saveAt(4, 'a_oggok')), 'whole')
  assert.equal(existsSync(journalPath(fileOf(dir, 'a_oggok'))), false)
  same(await readSavedGapsFile(fileOf(dir, 'a_oggok')), saveAt(4, 'a_oggok'))
})

test('a file or journal touched by anyone else makes the next save whole', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  await w.write(saveAt(0))
  await w.write(saveAt(1))
  // Someone writes the file whole (an older build, a restored backup).
  writeFileSync(fileOf(dir), JSON.stringify(saveAt(7)))
  assert.equal(await w.write(saveAt(2)), 'whole')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(2))
  await w.write(saveAt(3))
  rmSync(journalPath(fileOf(dir)))
  assert.equal(await w.write(saveAt(4)), 'whole', 'its journal removed')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(4))
})

/** The real disk, with one step made to fail on demand. */
function failing(dir: string): { io: SavedFileIo; fail: Set<string> } {
  const fail = new Set<string>()
  const io: SavedFileIo = {
    writeWhole: async (d, p, t) => {
      if (fail.has('whole')) throw new Error('ENOSPC')
      await nodeSavedFileIo.writeWhole(d, p, t)
    },
    append: async (p, t) => {
      if (fail.has('append-torn')) {
        // Half the line lands, then the disk fails.
        await nodeSavedFileIo.append(p, t.slice(0, Math.floor(t.length / 2)))
        throw new Error('EIO')
      }
      await nodeSavedFileIo.append(p, t)
    },
    remove: async (p) => {
      if (fail.has('remove')) throw new Error('EBUSY')
      await nodeSavedFileIo.remove(p)
    },
    mark: nodeSavedFileIo.mark
  }
  void dir
  return { io, fail }
}

test('a torn append loses that save only, and the next save is whole', async () => {
  const dir = tmp()
  const { io, fail } = failing(dir)
  const w = savedGapsWriter(dir, io)
  await w.write(saveAt(0))
  await w.write(saveAt(1))
  await w.write(saveAt(2))
  fail.add('append-torn')
  await assert.rejects(w.write(saveAt(3)), /EIO/)
  same(await readSavedGapsFile(fileOf(dir)), saveAt(2), 'the torn record is not read; every record before it is')
  fail.clear()
  assert.equal(await w.write(saveAt(4)), 'whole')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(4))
})

test('a whole write that fails leaves the old file and journal readable, and is tried whole again', async () => {
  const dir = tmp()
  const { io, fail } = failing(dir)
  const w = savedGapsWriter(dir, io)
  await w.write(saveAt(0))
  await w.write(saveAt(1))
  fail.add('whole')
  await assert.rejects(savedGapsWriter(dir, io).write(saveAt(2)), /ENOSPC/)
  same(await readSavedGapsFile(fileOf(dir)), saveAt(1))
  assert.equal(existsSync(`${fileOf(dir)}.tmp`), false, 'no temp file left behind')
  fail.clear()
  assert.equal(await w.write(saveAt(3)), 'journal', 'the first writer still holds the disk as it left it')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(3))
})

test('a crash between the whole write and the journal removal leaves a stale journal nobody reads', async () => {
  const dir = tmp()
  const { io, fail } = failing(dir)
  const w = savedGapsWriter(dir, io)
  await w.write(saveAt(0))
  await w.write(saveAt(1))
  fail.add('remove')
  // The next attach (a new writer) writes whole; the journal removal fails.
  const next = savedGapsWriter(dir, io)
  await assert.rejects(next.write(saveAt(5)), /EBUSY/)
  assert.ok(existsSync(journalPath(fileOf(dir))), 'the old journal is still there')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(5), 'it names the old file: stale, ignored')
  fail.clear()
  assert.equal(await next.write(saveAt(6)), 'whole', 'never appended to a stale journal')
  assert.equal(await next.write(saveAt(7)), 'journal')
  same(await readSavedGapsFile(fileOf(dir)), saveAt(7))
})

test('a journal cut at any byte or damaged anywhere reads back as an earlier save, never a broken one', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  for (let n = 0; n <= 3; n++) await w.write(saveAt(n))
  const base = readFileSync(fileOf(dir), 'utf8')
  const journal = readFileSync(journalPath(fileOf(dir)), 'utf8')
  const ends = [...journal.matchAll(/\n/g)].map((m) => (m.index ?? 0) + 1)
  const saves = [saveAt(0), saveAt(1), saveAt(2), saveAt(3)]
  const parse = (): SavedGaps => JSON.parse(base) as SavedGaps
  for (let cut = 0; cut <= journal.length; cut++) {
    const { saved, replay } = replaySavedJournal(parse(), base, journal.slice(0, cut))
    const whole = ends.filter((e) => e <= cut).length
    // Lines whole so far: the header, then one per save after the first.
    same(saved, saves[Math.max(0, whole - 1)], `cut at ${cut}`)
    if (cut < ends[0]) assert.equal(replay.ending, 'stale')
  }
  const r = rng(7)
  for (let k = 0; k < 200; k++) {
    const at = Math.floor(r() * journal.length)
    const damaged = journal.slice(0, at) + (journal[at] === 'x' ? 'y' : 'x') + journal.slice(at + 1)
    const { saved } = replaySavedJournal(parse(), base, damaged)
    assert.ok(saves.some((s) => JSON.stringify(s) === JSON.stringify(saved)), `damage at ${at}`)
  }
})

test('the journal is read before the file: a whole write between the two reads never loses a save', async () => {
  const src = tmp()
  const w = savedGapsWriter(src)
  for (let n = 0; n <= 2; n++) await w.write(saveAt(n))
  const baseText = readFileSync(fileOf(src), 'utf8')
  const journalText = readFileSync(journalPath(fileOf(src)), 'utf8')
  /** A reader over a copy of that disk, with the writer's fold-in steps landing after its reads. */
  const straddled = (moves: (f: string) => Record<number, () => void>): Promise<SavedGaps | null> => {
    const f = fileOf(tmp())
    writeFileSync(f, baseText)
    writeFileSync(journalPath(f), journalText)
    const m = moves(f)
    let n = 0
    return readSavedGapsFile(f, (p) => {
      const text = existsSync(p) ? readFileSync(p, 'utf8') : null
      m[++n]?.()
      return Promise.resolve(text)
    })
  }
  // The fold-in: the file replaced by the amended one, then the journal removed.
  const replace = (f: string) => (): void => writeFileSync(f, JSON.stringify(saveAt(2)))
  const drop = (f: string) => (): void => rmSync(journalPath(f), { force: true })
  const both = (f: string) => (): void => {
    replace(f)()
    drop(f)()
  }
  same(await straddled((f) => ({ 1: both(f) })), saveAt(2))
  same(await straddled((f) => ({ 1: replace(f), 2: drop(f) })), saveAt(2))
  same(await straddled((f) => ({ 2: both(f) })), saveAt(2))
  same(await straddled(() => ({})), saveAt(2))
})

test('one write at a time: saves called together land in order', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  await Promise.all([0, 1, 2, 3].map((n) => w.write(saveAt(n))))
  same(await readSavedGapsFile(fileOf(dir)), saveAt(3))
})

test('a reader mark moves with the journal, and the rare cons read through it', async () => {
  const dir = tmp()
  const w = savedGapsWriter(dir)
  const withCons = (n: number, cons: unknown[]): SavedGaps => {
    const s = saveAt(n)
    return { ...s, modules: { ...s.modules, gaps: { seq: s.modules.gaps.seq, state: { ...(s.modules.gaps.state as object), mobCons: cons } } } }
  }
  await w.write(withCons(0, [{ mob: 'a kobold', zone: "Nagafen's Lair", min: 20, max: 22, n: 9 }]))
  assert.deepEqual(await savedRareCons(dir), [])
  const before = await savedGapsMark(fileOf(dir))
  await w.write(withCons(1, [{ mob: 'A noxious spider', zone: "Nagafen's Lair", min: 30, max: 30, n: 1, rare: true }, { mob: 'a kobold', zone: "Nagafen's Lair", min: 20, max: 22, n: 9 }]))
  assert.notEqual(await savedGapsMark(fileOf(dir)), before)
  assert.deepEqual(await savedRareCons(dir), [{ mob: 'A noxious spider', zone: "Nagafen's Lair", n: 1, rare: true }], 'a con saved in the journal reaches the overlay')
  assert.equal(await savedGapsMark(join(dir, 'missing.json')), null)
})
