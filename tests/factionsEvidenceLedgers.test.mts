// ============================================================================
// factionsEvidenceLedgers.test.mts — the Factions tab reads an archived log's faction lines from
// the ledgers the log archive leaves (log archive step 4.16, shared/factionLedger.ts), and the live
// log's from the engine's `factionLog` module (fork #20: main reads no log since 2026-12-05).
// ============================================================================
//
// A real folder laid out as the game's: `Logs/companion-archive/` with the ledgers; the live log's
// lines go to the engine model (tests/factionLogFixture.mts), never to a file main reads. Every
// answer is also held against the old uncapped read of the same lines (`fullRead`). Times are built
// with `parseEqTimestamp` itself, so the tests hold on any host zone.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFactionEvidence, readLedgers, resetFactionEvidenceMemo, withLedgers, type FactionLogSource } from '../src/main/factionsEvidence'
import { parseFactionLogLine, type FactionEvidenceReport } from '../src/shared/factionLog'
import { FACTION_LEDGER_DIR, LedgerBuilder, ledgerEventOf, ledgerFileName, type FactionLedger } from '../src/shared/factionLedger'
import { parseEqTimestamp } from '../src/shared/spellKey'
import { FactionLogModel, fullRead } from './factionLogFixture.mts'

const at = (hms: string): number => parseEqTimestamp(`Sun Aug 02 ${hms} 2026`)
const line = (hms: string, text: string): string => `[Sun Aug 02 ${hms} 2026] ${text}`
const adj = (who: string, n: number): string => `Your faction standing with ${who} has been adjusted by ${n}.`
const best = (who: string): string => `Your faction standing with ${who} could not possibly get any better.`

const LOG = 'eqlog_Primitive_freeport.txt'

function ledgerOf(lines: string[], segment: string, log = LOG): FactionLedger {
  const b = new LedgerBuilder()
  for (const l of lines) b.add(l)
  return b.build(log, segment)
}

/** A game folder with the given ledgers beside the live log's place; the live lines are the engine's. */
interface Install {
  logPath: string
  live: string[]
  ledgers: FactionLedger[]
}

function install(live: string[], ledgers: FactionLedger[]): Install {
  const logs = join(mkdtempSync(join(tmpdir(), 'factionledgers-')), 'Logs')
  mkdirSync(join(logs, FACTION_LEDGER_DIR), { recursive: true })
  for (const l of ledgers) writeFileSync(join(logs, FACTION_LEDGER_DIR, ledgerFileName(l.segment)), JSON.stringify(l))
  return { logPath: join(logs, LOG), live, ledgers }
}

/** The engine as main sees it: the model's state, and a cursor count that moves on every ask. */
function engineOf(live: readonly string[]): FactionLogSource {
  let n = 0
  return { state: () => Promise.resolve(new FactionLogModel().addAll(live).state()), mark: () => ++n }
}

/** Main's answer from the engine, checked equal to the old full read of the same lines. */
async function read(i: Install, sinceMs: number, recentFromMs?: number): Promise<FactionEvidenceReport | null> {
  resetFactionEvidenceMemo()
  const got = await readFactionEvidence(i.logPath, sinceMs, recentFromMs, engineOf(i.live))
  assert.deepEqual(got, fullRead(i.live, i.ledgers, sinceMs, recentFromMs), 'the engine answer is the full read')
  return got
}

const ARCHIVED = [
  line('10:00:00', 'You are hungry.'),
  line('10:05:00', adj('Heretics', -5)),
  line('10:06:00', adj('Heretics', -5)),
  line('10:07:00', best('Ring of Scale'))
]

test('an archived stretch after the dump is joined to the live log, and the window reaches the dump', async () => {
  const inst = install([line('11:00:00', 'You are hungry.'), line('11:01:00', adj('Heretics', -2))], [ledgerOf(ARCHIVED, 'seg-1')])
  const r = await read(inst, at('10:05:30'))
  assert.ok(r)
  assert.equal(r.complete, true)
  const by = new Map(r.rows.map((x) => [x.name, x]))
  assert.deepEqual(by.get('Heretics'), { name: 'Heretics', cap: null, sum: -7, hits: 2 })
  assert.equal(by.get('Ring of Scale')?.cap, 'high')
})

test('a dump older than every archive is not complete: the lines before the first archive are gone', async () => {
  const inst = install([line('11:00:00', 'You are hungry.')], [ledgerOf(ARCHIVED, 'seg-1')])
  const r = await read(inst, at('09:00:00'))
  assert.equal(r?.complete, false)
})

test('with no ledger the reader is what it was: an untruncated live log is complete', async () => {
  const inst = install([line('11:00:00', adj('Heretics', 1))], [])
  const r = await read(inst, at('09:00:00'))
  assert.equal(r?.complete, true)
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: 1, hits: 1 }])
})

test('a ledger of another character, or one that does not parse, is skipped', () => {
  const inst = install([], [ledgerOf(ARCHIVED, 'seg-mine'), ledgerOf(ARCHIVED, 'seg-other', 'eqlog_Someone_else.txt')])
  writeFileSync(join(inst.logPath, '..', FACTION_LEDGER_DIR, 'broken.factions.json'), '{ not json')
  assert.deepEqual(readLedgers(inst.logPath).map((l) => l.segment), ['seg-mine'])
})

test('a backup of the live log beside the live log counts nothing twice', async () => {
  const live = [line('10:00:00', 'You are hungry.'), line('10:05:00', adj('Heretics', -5))]
  const inst = install(live, [ledgerOf(live, 'backup')])
  const r = await read(inst, at('09:00:00'))
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: -5, hits: 1 }])
})

test('the ledger reads a line exactly as the tab does (the reading is restated there)', () => {
  const lines = [
    adj('Heretics', -5),
    'Your faction standing with Kerra has been adjusted by (+12).',
    best('Ring of Scale'),
    'Your faction standing with Agents of Mistmoore could not possibly get any worse.',
    'You have slain a gnoll!'
  ]
  for (const l of lines) {
    const a = parseFactionLogLine(l)
    const b = ledgerEventOf(l, 1)
    if (a === null) assert.equal(b, null, l)
    else assert.deepEqual(a, b === null ? null : b.kind === 'adjust' ? { name: b.name, kind: b.kind, amount: b.amount } : { name: b.name, kind: b.kind, cap: b.cap }, l)
  }
})

test('a live log just archived (the engine read an empty one) still reads the ledgers', async () => {
  const inst = install([], [ledgerOf(ARCHIVED, 'seg-1')])
  const empty = await read(inst, at('10:05:30'))
  assert.equal(empty?.complete, true)
  assert.deepEqual(empty?.rows.find((x) => x.name === 'Heretics'), { name: 'Heretics', cap: null, sum: -5, hits: 1 })
})

test('with neither a live log nor a ledger there is nothing to report', async () => {
  const inst = install([], [])
  assert.equal(await read(inst, at('09:00:00')), null)
})

test('the recent tally reads the live log from its own start, whatever the dump age, and only when asked', async () => {
  const inst = install(
    [line('11:00:00', adj('Heretics', -2)), line('11:20:00', adj('Heretics', -3)), line('11:21:00', best('Ring of Scale'))],
    []
  )
  // The dump was written after every line: nothing corrects it, yet the last half hour still moved.
  const r = await read(inst, at('12:00:00'), at('11:10:00'))
  assert.ok(r)
  assert.deepEqual(r.rows, [])
  assert.equal(r.recentFromMs, at('11:10:00'))
  assert.deepEqual(r.recent, [
    { name: 'Heretics', hits: 1, net: -3, lastTs: at('11:20:00') },
    { name: 'Ring of Scale', hits: 1, net: 0, lastTs: at('11:21:00') }
  ])
  assert.equal((await read(inst, at('12:00:00')))?.recent, undefined)
})

const KERRA_ARCHIVED = [
  line('10:00:00', 'You are hungry.'),
  line('10:50:00', adj('Kerra Isle', 5)),
  line('10:55:00', adj('Kerra Isle', 5))
]

test('the recent tally reaches into an archive ledger, so a restart after play still shows what moved', async () => {
  const inst = install(
    [line('11:00:00', 'You are hungry.'), line('11:01:00', adj('Kerra Isle', 5))],
    [ledgerOf(KERRA_ARCHIVED, 'seg-1')]
  )
  const r = await read(inst, at('12:00:00'), at('10:45:00'))
  assert.deepEqual(r?.recent, [{ name: 'Kerra Isle', hits: 3, net: 15, lastTs: at('11:01:00') }])
  // A ledger line before the window is left out; one in the window's first second is in.
  const later = await read(inst, at('12:00:00'), at('10:52:00'))
  assert.deepEqual(later?.recent, [{ name: 'Kerra Isle', hits: 2, net: 10, lastTs: at('11:01:00') }])
  const onTheSecond = await read(inst, at('12:00:00'), at('10:50:00'))
  assert.equal(onTheSecond?.recent?.[0]?.hits, 3)
})

test('a log just archived (the engine read an empty one) still answers the recent window', async () => {
  const inst = install([], [ledgerOf(KERRA_ARCHIVED, 'seg-1')])
  const want = [{ name: 'Kerra Isle', hits: 2, net: 10, lastTs: at('10:55:00') }]
  const empty = await read(inst, at('12:00:00'), at('10:45:00'))
  assert.equal(empty?.recentFromMs, at('10:45:00'))
  assert.deepEqual(empty?.recent, want)
  // Not asked for, not tallied: the report is what it was.
  assert.equal((await read(inst, at('12:00:00')))?.recent, undefined)
})

// The dump's mtime carries milliseconds; a log line carries whole seconds. So a line stamped in the
// dump's own second may be older or newer than the dump, and only the game's receipt line says which.
const DUMP_DONE = 'Outputfile Complete: Primitive_freeport-WAR-Factions.txt'

test('in the dump second, a faction line after the game says the dump is done counts', async () => {
  const inst = install(
    [line('10:00:00', adj('Test Faction', 5)), line('10:00:00', DUMP_DONE), line('10:00:00', adj('Test Faction', 7))],
    []
  )
  const r = await read(inst, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [{ name: 'Test Faction', cap: null, sum: 7, hits: 1 }])
})

test('in the dump second, with no receipt line the order is unknown and the second is left out', async () => {
  const inst = install([line('10:00:00', adj('Test Faction', 5)), line('10:00:01', adj('Other Faction', 1))], [])
  const r = await read(inst, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [{ name: 'Other Faction', cap: null, sum: 1, hits: 1 }])
})

test('in the dump second, a faction line before the receipt is in the dump already and is not added again', async () => {
  const inst = install([line('10:00:00', adj('Test Faction', 5)), line('10:00:00', DUMP_DONE)], [])
  const r = await read(inst, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [])
})

test('only the faction dump receipt of that second opens it: another dump, an older one, or chat does not', async () => {
  const after = line('10:00:00', adj('Test Faction', 7))
  for (const notIt of [
    line('10:00:00', 'Outputfile Complete: Primitive_freeport-Inventory.txt'),
    line('09:59:59', DUMP_DONE),
    line('10:00:00', `You say, '${DUMP_DONE}'`)
  ]) {
    const r = await read(install([notIt, after], []), at('10:00:00') + 700)
    assert.deepEqual(r?.rows, [], notIt)
  }
})

test('a backup of the live log counts nothing twice in the recent tally', async () => {
  const live = [line('10:00:00', 'You are hungry.'), line('10:05:00', adj('Heretics', -5))]
  const inst = install(live, [ledgerOf(live, 'backup')])
  const r = await read(inst, at('12:00:00'), at('09:00:00'))
  assert.deepEqual(r?.recent, [{ name: 'Heretics', hits: 1, net: -5, lastTs: at('10:05:00') }])
})

// ---- a live log of any size (archive audit 2026-11-29, #9; fork #20) ----------------------------
// The file read was a 32 MB tail plus up to 480 MB before it, so a read could be cut. The engine reads
// every line from byte 0, so nothing after the dump is ever skipped and the window is complete.

const clock = (sec: number): string => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}
const FILLER = 'You slash a gnoll for 137 points of damage. Fillerfillerfillerfillerfiller.'
/** From 01:00:00, one line a second, a Heretics hit every 600 s and the given lines at their second. */
function bigLog(extra = new Map<number, string>()): string[] {
  const out: string[] = []
  for (let sec = 3600; sec < 3600 + 32_000; sec++) {
    out.push(line(clock(sec), sec % 600 === 0 ? adj('Heretics', -1) : FILLER))
    const more = extra.get(sec)
    if (more !== undefined) out.push(line(clock(sec), more))
  }
  return out
}

test('a long live log: every line after the dump counts, and the window says complete', async () => {
  const r = await read(install(bigLog(), []), at('06:00:00'))
  assert.equal(r?.complete, true)
  // 06:10 .. 09:50 every 600 s: 23 hits.
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: -23, hits: 23 }])
})

test('the dump-second receipt deep in the log still opens that second', async () => {
  const lines = bigLog(new Map([[3 * 3600 + 5, DUMP_DONE]]))
  const receipt = lines.indexOf(line('03:00:05', DUMP_DONE))
  lines.splice(receipt, 0, line('03:00:05', adj('Before Faction', 5)))
  lines.splice(receipt + 2, 0, line('03:00:05', adj('After Faction', 3)))
  const r = await read(install(lines, []), at('03:00:05') + 700)
  assert.equal(r?.rows.find((x) => x.name === 'After Faction')?.sum, 3)
  assert.equal(r?.rows.find((x) => x.name === 'Before Faction'), undefined, 'in the dump already')
})

test('a dump older than the live log: every live line counts, and the ledgers before it carry the window to the dump', async () => {
  const inst = install(bigLog(), [ledgerOf([line('00:10:00', 'You are hungry.'), line('00:20:00', adj('Heretics', -5))], 'seg-1')])
  const r = await read(inst, at('00:15:00'))
  assert.equal(r?.complete, true)
  // The ledger's -5, then every live hit 01:00 .. 09:50 (54 of them).
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: -59, hits: 55 }])
})

test('withLedgers: live lines that are not the whole live log are complete only on their own', () => {
  const ledger = ledgerOf([line('00:10:00', 'You are hungry.'), line('00:20:00', adj('Heretics', -5))], 'seg-1')
  const live = { rows: [], windowStartTs: at('05:00:00'), liveComplete: false }
  assert.equal(withLedgers([ledger], { ...live, liveWhole: false }, at('00:15:00')).complete, false)
  assert.equal(withLedgers([ledger], { ...live, liveWhole: true }, at('00:15:00')).complete, true)
})

test('an engine that cannot answer is no report: the tab shows the dump alone', async () => {
  resetFactionEvidenceMemo()
  const inst = install([line('10:00:00', adj('Heretics', 1))], [])
  assert.equal(await readFactionEvidence(inst.logPath, at('09:00:00'), undefined, { state: () => Promise.resolve(null), mark: () => 0 }), null)
})
