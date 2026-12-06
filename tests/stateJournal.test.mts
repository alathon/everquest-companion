// ============================================================================
// stateJournal.test.mts — the engine's state-file journal, read by the app (2026-12-05).
// ============================================================================
//
// The engine appends what changed to `<file>.journal` instead of rewriting `resist-ledger.json`
// and `message-overlay.json` whole every minute (engine/crates/engined/src/state_journal.rs). The
// app reads the files in three places while a journal can stand beside them; each must see what
// the engine holds. The fixtures under tests/fixtures/engine-state-journal/ are written by the
// engine's own writer and pinned by a cargo test (`state_track_tests.rs`), so both readers are
// held to one set of bytes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { journalPath, LEDGER_SHAPE, OVERLAY_SHAPE, readEngineState, replayJournal, type StateDoc } from '../src/main/dataServer/stateJournal'
import { fingerprint } from '../src/main/resist/ledgerFile'
import { archiveBuckets, placeArchivedBuckets, resetArchiveBucketsForTests, waitForEngineWrite } from '../src/main/logArchive/engineBuckets'

const FIXTURES = join(import.meta.dirname, 'fixtures', 'engine-state-journal')
const fixture = (name: string): string => readFileSync(join(FIXTURES, name), 'utf8')

const frame = (json: string): string => `${fingerprint(json)} ${json}\n`
const header = (base: string): string => frame(JSON.stringify({ journal: 1, base: fingerprint(base) }))

const row = (mob: string, resist: number): Record<string, unknown> => ({ mobKey: mob, spellKey: 'malosi', resist, land: 1 })
const BASE = JSON.stringify({
  version: 3,
  sources: [
    { key: 'archive:x', rows: [row('a bat', 4)] },
    { key: 'me_server', rows: [row('a rat', 1)] }
  ]
})

function replayed(base: string, journal: string): { doc: StateDoc; how: ReturnType<typeof replayJournal> } {
  const doc = JSON.parse(base) as StateDoc
  const how = replayJournal(doc, base, journal, LEDGER_SHAPE)
  return { doc, how }
}

const mobs = (doc: StateDoc, key: string): unknown[] =>
  ((doc.sources.find((s) => s.key === key)?.rows as { mobKey: string; resist: number }[] | undefined) ?? []).map((r) => `${r.mobKey}:${r.resist}`)

test('the engine-written ledger journal replays to the file the engine compacts it to', () => {
  const base = fixture('resist-ledger.json')
  const doc = JSON.parse(base) as StateDoc
  const how = replayJournal(doc, base, fixture('resist-ledger.json.journal'), LEDGER_SHAPE)
  assert.equal(how.ending, 'clean')
  assert.ok(how.applied >= 3, `${how.applied} records`)
  assert.equal(JSON.stringify(doc), fixture('resist-ledger.expected.json'))
})

test('the engine-written overlay journal replays to the register the engine compacts it to', () => {
  const base = fixture('message-overlay.json')
  const doc = JSON.parse(base) as StateDoc
  const how = replayJournal(doc, base, fixture('message-overlay.json.journal'), OVERLAY_SHAPE)
  assert.equal(how.ending, 'clean')
  assert.ok(how.applied >= 3, `${how.applied} records`)
  assert.equal(JSON.stringify(doc), fixture('message-overlay.expected.json'))
})

test('ops replace and insert in order, and a new ledger bucket takes its sorted place', () => {
  const r1 = JSON.stringify({ seq: 1, sources: [{ key: 'me_server', ops: [['r', 0, row('a rat', 5)], ['i', 0, row('a bat', 1)], ['i', 2, row('a wolf', 2)]] }] })
  const r2 = JSON.stringify({ seq: 2, sources: [{ key: 'b_server', all: [row('a gnoll', 3)] }] })
  const { doc, how } = replayed(BASE, header(BASE) + frame(r1) + frame(r2))
  assert.deepEqual(how, { applied: 2, ending: 'clean' })
  assert.deepEqual(
    doc.sources.map((s) => s.key),
    ['archive:x', 'b_server', 'me_server']
  )
  assert.deepEqual(mobs(doc, 'me_server'), ['a bat:1', 'a rat:5', 'a wolf:2'])
})

test('a journal for other bytes is stale and changes nothing', () => {
  const r1 = JSON.stringify({ seq: 1, sources: [{ key: 'me_server', all: [row('a rat', 99)] }] })
  const other = BASE.replace('"resist":4', '"resist":5')
  const { doc, how } = replayed(other, header(BASE) + frame(r1))
  assert.deepEqual(how, { applied: 0, ending: 'stale' })
  assert.deepEqual(mobs(doc, 'me_server'), ['a rat:1'])
  assert.equal(replayed(BASE, '').how.ending, 'stale')
})

test('a cut-short last line keeps every record before it', () => {
  const r = (n: number): string => JSON.stringify({ seq: n, sources: [{ key: 'me_server', ops: [['r', 0, row('a rat', n)]] }] })
  const one = header(BASE) + frame(r(2))
  const whole = one + frame(r(3))
  for (let cut = one.length; cut < whole.length; cut++) {
    const { doc, how } = replayed(BASE, whole.slice(0, cut))
    assert.equal(how.applied, 1, `cut at ${cut}`)
    assert.equal(how.ending, cut === one.length ? 'clean' : 'damaged', `cut at ${cut}`)
    assert.deepEqual(mobs(doc, 'me_server'), ['a rat:2'], `cut at ${cut}`)
  }
})

test('a damaged line ends the replay, and a record that cannot land is not half applied', () => {
  const r = (n: number): string => JSON.stringify({ seq: n, sources: [{ key: 'me_server', ops: [['r', 0, row('a rat', n)]] }] })
  const text = header(BASE) + frame(r(2)) + frame(r(3)) + frame(r(4))
  const damaged = text.replace('"resist":3', '"resist":8')
  const a = replayed(BASE, damaged)
  assert.deepEqual(a.how, { applied: 1, ending: 'damaged' })
  assert.deepEqual(mobs(a.doc, 'me_server'), ['a rat:2'])
  const half = JSON.stringify({ seq: 1, sources: [{ key: 'me_server', ops: [['r', 0, row('a rat', 7)], ['r', 5, row('a rat', 8)]] }] })
  const b = replayed(BASE, header(BASE) + frame(half))
  assert.deepEqual(b.how, { applied: 0, ending: 'damaged' })
  assert.deepEqual(mobs(b.doc, 'me_server'), ['a rat:1'])
})

// ---------------------------------------------------------------------------- the app's readers

const ME = 'primitive_freeport'

function profile(): string {
  const dir = mkdtempSync(join(tmpdir(), 'statejournal-'))
  const ledger = JSON.stringify({ version: 3, sources: [{ key: ME, rows: [row('a gnoll', 40)] }] })
  writeFileSync(join(dir, 'resist-ledger.json'), ledger)
  // The engine's later minute: the gnoll counted again, a bat new.
  const rec = JSON.stringify({ seq: 1, sources: [{ key: ME, all: [row('a bat', 2), row('a gnoll', 41)] }] })
  writeFileSync(journalPath(join(dir, 'resist-ledger.json')), header(ledger) + frame(rec))
  return dir
}

test('readEngineState applies the journal and says one was there', () => {
  const dir = profile()
  const read = readEngineState(join(dir, 'resist-ledger.json'), LEDGER_SHAPE)
  assert.ok(read !== null)
  assert.equal(read.journal, true)
  assert.deepEqual(read.replay, { applied: 1, ending: 'clean' })
  assert.deepEqual(mobs(read.doc, ME), ['a bat:2', 'a gnoll:41'])
})

// The engine writes the file whole (its fold-in, or a whole write from memory) by replacing the file
// and THEN taking the journal away. A read that straddles that write must not come back with the old
// file and no journal: that is the file alone, a journal's worth of records behind, and the archive
// would stash it as the character's history (seen against a release engine, 2026-12-05).
test('an engine write between the two reads never reads back as the old file alone', () => {
  const amended = JSON.stringify({ version: 3, sources: [{ key: ME, rows: [row('a bat', 2), row('a gnoll', 41)] }] })
  const real = (p: string): string | null => {
    try {
      return readFileSync(p, 'utf8')
    } catch {
      return null
    }
  }
  // `moves[n]` runs after the reader's nth read: the engine's two steps, wherever they fall.
  const straddled = (moves: Record<number, (ledger: string) => void>): string[] => {
    const ledger = join(profile(), 'resist-ledger.json')
    let n = 0
    const read = readEngineState(ledger, LEDGER_SHAPE, (p) => {
      const text = real(p)
      moves[++n]?.(ledger)
      return text
    })
    assert.ok(read !== null)
    return mobs(read.doc, ME) as string[]
  }
  const replace = (ledger: string): void => writeFileSync(ledger, amended)
  const dropJournal = (ledger: string): void => rmSync(journalPath(ledger))
  const whole = (ledger: string): void => {
    replace(ledger)
    dropJournal(ledger)
  }
  const held = ['a bat:2', 'a gnoll:41']
  // The whole write lands between the reader's first read and its second...
  assert.deepEqual(straddled({ 1: whole }), held)
  // ...or its two steps land apart, the reader's reads between and after them...
  assert.deepEqual(straddled({ 1: replace, 2: dropJournal }), held)
  assert.deepEqual(straddled({ 1: replace, 3: dropJournal }), held)
  // ...or it lands before or after both reads.
  assert.deepEqual(straddled({ 2: whole }), held)
  assert.deepEqual(straddled({}), held)
})

test('the archive takes the character bucket as the engine holds it, journal included', async () => {
  resetArchiveBucketsForTests()
  const userData = profile()
  const archive = join(userData, 'log-archive')
  const b = archiveBuckets(userData, ME, { now: () => 0, sleep: () => Promise.resolve(), mtime: () => 1 })
  await b.settle()
  b.take()
  b.keep(archive, 'seg-1', true)
  const stash = JSON.parse(readFileSync(join(archive, 'seg-1.buckets.json'), 'utf8')) as { buckets: Record<string, { source: { rows: unknown[] } }> }
  assert.equal(stash.buckets['resist-ledger.json'].source.rows.length, 2)
})

test('a launch edit writes the amended file whole and takes the journal away', () => {
  const userData = profile()
  const ledger = join(userData, 'resist-ledger.json')
  // Switch off: carried keys are taken out. There are none, so nothing is written...
  placeArchivedBuckets({ on: () => false, userData, dir: join(userData, 'none'), stateOf: () => null, note: () => undefined })
  assert.ok(existsSync(journalPath(ledger)), 'nothing to change, nothing written')
  // ...and with one, the file is written from what the engine holds and its journal goes.
  const withKey = JSON.parse(readFileSync(ledger, 'utf8')) as StateDoc
  withKey.sources.push({ key: 'archive:old', rows: [row('a wolf', 1)] })
  const text = JSON.stringify(withKey)
  writeFileSync(ledger, text)
  const rec = JSON.stringify({ seq: 1, sources: [{ key: ME, all: [row('a bat', 2), row('a gnoll', 41)] }] })
  writeFileSync(journalPath(ledger), header(text) + frame(rec))
  placeArchivedBuckets({ on: () => false, userData, dir: join(userData, 'none'), stateOf: () => null, note: () => undefined })
  assert.equal(existsSync(journalPath(ledger)), false)
  const after = JSON.parse(readFileSync(ledger, 'utf8')) as StateDoc
  assert.deepEqual(after.sources.map((s) => s.key), [ME])
  assert.deepEqual(mobs(after, ME), ['a bat:2', 'a gnoll:41'])
})

test('a journal record counts as the engine write the archive waits for', async () => {
  const userData = profile()
  let now = 1_000
  const seen = await waitForEngineWrite(userData, {
    now: () => now,
    sleep: async (ms) => {
      now += ms
    },
    mtime: (p) => (p.endsWith('.journal') ? 5_000 : 0)
  })
  assert.equal(seen, true)
})
