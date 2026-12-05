// ============================================================================
// logArchiveLedgerEngine.test.mts — an archive's faction ledger built from the engine's lines equals
// the ledger read from the whole moved log (2026-12-05, "The log: one reader, the engine").
// ============================================================================
//
// The archive used to stream the whole moved log through the ledger builder: a second read of every
// byte the engine had already read. It now takes the engine's `factionLog/lines` inside the capture
// and reads only the head, the 64 KiB before the engine's mark, and the lines after it
// (factionLedgerFile.ts). The engine is modelled line for line (factionLogFixture.mts); the model
// and the engine are both held to `tests/fixtures/faction-log.lines.json`
// (engine/crates/fold/tests/faction_log_fixture.rs). The oracle is the old streamed ledger.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readLogPrefix } from '../src/main/logArchive/logPrefix'
import { captureSegment } from '../src/main/logArchive/capture'
import { backupLog } from '../src/main/logArchive/backup'
import { buildFactionLedger, ledgerFromEngine, writeFactionLedger, type EngineLines, type LedgerSource } from '../src/main/logArchive/factionLedgerFile'
import { rotateLog } from '../src/main/logArchive/rotate'
import { listSegments, writeSegment } from '../src/main/logArchive/segmentStore'
import { ledgerFileName, parseLedger } from '../src/shared/factionLedger'
import { parseFactionLines } from '../src/shared/factionLogEngine'
import { FactionLogModel, relativeFactionLines } from './factionLogFixture.mts'

const FIXTURE = readFileSync(new URL('./fixtures/faction-log.log', import.meta.url), 'latin1')
const LOG = 'eqlog_Primitive_freeport.txt'

function tempFile(name: string, text: string): string {
  const root = mkdtempSync(join(tmpdir(), 'ledgerengine-'))
  const path = join(root, name)
  writeFileSync(path, text, 'latin1')
  return path
}

/** The engine's part after reading the file's first `bytes`: the model fed exactly those lines. */
function engineAfter(text: string, bytes: number): EngineLines {
  return { bytes, part: new FactionLogModel().addAll(text.slice(0, bytes).split(/\r?\n/)).linesPart() }
}

/** Every byte offset just past a line's end (the places the engine's mark can sit). */
function lineEnds(text: string): number[] {
  const out: number[] = []
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) out.push(i + 1)
  return out
}

/** Marks to try: the first and last few line ends, those around 64 KiB and 128 KiB (where the two
 *  windows change shape), every line end of the fixture's first 40 lines (a cap run straddles the
 *  mark there), and an even spread of the rest (each try rebuilds the engine's part from scratch). */
function marksIn(text: string): number[] {
  const ends = lineEnds(text)
  const K = 64 * 1024
  const pick = new Set([...ends.slice(0, 40), ...ends.slice(-3), ...ends.filter((_, i) => i % Math.ceil(ends.length / 60) === 0)])
  for (const edge of [K, 2 * K]) for (const n of ends.filter((e) => Math.abs(e - edge) < 400)) pick.add(n)
  return [...pick].sort((a, b) => a - b)
}

/** A log past 64 KiB, so the head and the before-the-mark windows are each a part of it: the
 *  fixture's lines with filler between them, stamped as the line before. */
function longLog(eol: string): string {
  const out: string[] = []
  for (const line of FIXTURE.split(/\r?\n/).filter((l) => l !== '')) {
    out.push(line)
    const stamp = line.slice(0, line.indexOf(']') + 1)
    for (let i = 0; i < 4; i++) out.push(`${stamp} You slash a gnoll for ${i + 10} points of damage.`)
  }
  return out.join(eol) + eol
}

test('the TS model gives the lines golden the engine is held to (faction_log_fixture.rs)', () => {
  const golden: unknown = JSON.parse(readFileSync(new URL('./fixtures/faction-log.lines.json', import.meta.url), 'utf8'))
  const part = new FactionLogModel().addAll(FIXTURE.split(/\r?\n/)).linesPart()
  assert.equal(part.lines.length, 309)
  assert.deepEqual(relativeFactionLines(part), golden)
  assert.deepEqual(parseFactionLines(part), part, 'the part parses as served')
})

for (const [label, text] of [
  ['the fixture log (CRLF)', FIXTURE],
  ['the fixture log (LF)', FIXTURE.replace(/\r\n/g, '\n')],
  ['a log past 64 KiB (CRLF)', longLog('\r\n')],
  ['a log past 64 KiB (LF)', longLog('\n')]
] as const) {
  test(`EQUALITY, ${label}: the engine's lines for the first N bytes plus the lines after N give the streamed ledger`, async () => {
    const path = tempFile(LOG, text)
    const source: LedgerSource = { path, gz: false, logName: LOG }
    const oracle = await buildFactionLedger(source, 'seg')
    assert.ok(oracle.events.length > 100 && oracle.events.some((e) => e.kind === 'cap' && e.n > 1), 'adjustments and cap runs')
    const marks = marksIn(text)
    assert.ok(marks.length > 90)
    for (const n of marks) {
      const got = await ledgerFromEngine({ ...source, engine: engineAfter(text, n) }, 'seg')
      assert.deepEqual(got, oracle, `mark at byte ${n}`)
    }
  })
}

test('the lines are not used when they cannot be shown to stand for the file; the log is read as before', async () => {
  const path = tempFile(LOG, FIXTURE)
  const source: LedgerSource = { path, gz: false, logName: LOG }
  const oracle = await buildFactionLedger(source, 'seg')
  const at = lineEnds(FIXTURE)[300]
  const good = engineAfter(FIXTURE, at)
  const cases: [string, LedgerSource][] = [
    ['a mark inside a line', { ...source, engine: { ...good, bytes: at - 3 } }],
    ['a mark past the end of the file', { ...source, engine: { ...good, bytes: FIXTURE.length + 10 } }],
    ['lines whose first line is not the file’s (folded across another file)', { ...source, engine: { ...good, part: { ...good.part, firstTs: good.part.firstTs - 86_400_000 } } }],
    ['no mark', { ...source, engine: { ...good, bytes: 0 } }]
  ]
  for (const [why, s] of cases) {
    assert.equal(await ledgerFromEngine(s, 'seg'), null, why)
    assert.deepEqual(await buildFactionLedger(s, 'seg'), oracle, `${why}: streamed`)
  }
  const gz = tempFile('a.log.gz', '')
  writeFileSync(gz, gzipSync(Buffer.from(FIXTURE, 'latin1')))
  assert.equal(await ledgerFromEngine({ path: gz, gz: true, logName: LOG, engine: good }, 'seg'), null, 'a compressed archive (Refresh) is streamed')
})

test('the archive: the ledger written from the engine’s lines is the one the whole log gave, lines written during the move included', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ledgerengine-'))
  const logs = join(root, 'Logs')
  const dir = join(root, 'archive')
  mkdirSync(logs, { recursive: true })
  mkdirSync(dir, { recursive: true })
  const logPath = join(logs, LOG)
  const text = longLog('\r\n')
  writeFileSync(logPath, text, 'latin1')
  const c = await captureSegment({
    on: () => true,
    attached: () => ({ character: 'primitive_freeport', logPath }),
    health: async () => ({ status: 'live', mark: { log: logPath, offset: text.length }, events: 4 }),
    snapshot: async () => ({ seq: 1, state: {} }),
    fights: async () => [],
    factionLines: async () => engineAfter(text, text.length).part,
    readPrefix: readLogPrefix,
    producedBy: () => ({ app: '1.0.0', engine: '1.0.0' })
  })
  assert.ok(c.ok && c.factionLines !== null, 'the capture carries the engine’s lines')
  const during = '[Thu Aug 06 10:00:00 2026] Your faction standing with Kerra Isle has been adjusted by 3.\r\n'
  writeFileSync(logPath, text + during, 'latin1')
  let fromEngine = false
  const engine: EngineLines = { bytes: c.segment.log.bytes, part: c.factionLines }
  const r = await rotateLog(logPath, dir, c.segment, {
    backup: backupLog,
    writeSegment,
    readSegment: (d, id) => listSegments(d).segments.find((s) => s.id === id) ?? null,
    factionLedger: async (d, id, source) => {
      fromEngine = (await writeFactionLedger(d, id, { ...source, engine })).fromEngine
    }
  })
  assert.ok(r.ok)
  assert.ok(fromEngine, 'built from the engine’s lines')
  const written = parseLedger(JSON.parse(readFileSync(join(dir, ledgerFileName(c.segment.id)), 'utf8')))
  const whole = tempFile(LOG, text + during)
  assert.deepEqual(written, await buildFactionLedger({ path: whole, gz: false, logName: LOG }, c.segment.id))
  assert.equal(written?.events.at(-1)?.name, 'Kerra Isle', 'the line written during the move is in it')
})

test('a capture whose engine cannot give the lines is still taken; the ledger is then read from the log', async () => {
  const logPath = tempFile(LOG, FIXTURE)
  const c = await captureSegment({
    on: () => true,
    attached: () => ({ character: 'primitive_freeport', logPath }),
    health: async () => ({ status: 'live', mark: { log: logPath, offset: FIXTURE.length }, events: 4 }),
    snapshot: async () => ({ seq: 1, state: {} }),
    fights: async () => [],
    factionLines: () => Promise.reject(new Error('the engine folds no module named "factionLog/lines"')),
    readPrefix: readLogPrefix,
    producedBy: () => ({ app: '1.0.0', engine: '1.0.0' })
  })
  assert.ok(c.ok)
  assert.equal(c.factionLines, null)
})
