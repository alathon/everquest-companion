// ============================================================================
// factionsEvidenceLedgers.test.mts — the Factions tab reads an archived log's faction lines from
// the ledgers the log archive leaves (log archive step 4.16, shared/factionLedger.ts).
// ============================================================================
//
// A real folder laid out as the game's: `Logs/eqlog_….txt` and `Logs/companion-archive/`. Times are
// built with `parseEqTimestamp` itself, so the tests hold on any host zone.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFactionEvidence, readLedgers, withLedgers } from '../src/main/factionsEvidence'
import { parseFactionLogLine } from '../src/shared/factionLog'
import { FACTION_LEDGER_DIR, LedgerBuilder, ledgerEventOf, ledgerFileName, type FactionLedger } from '../src/shared/factionLedger'
import { parseEqTimestamp } from '../src/shared/spellKey'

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

/** A game folder with a live log and the given ledgers beside it. */
function install(live: string[], ledgers: FactionLedger[]): string {
  const logs = join(mkdtempSync(join(tmpdir(), 'factionledgers-')), 'Logs')
  mkdirSync(join(logs, FACTION_LEDGER_DIR), { recursive: true })
  const logPath = join(logs, LOG)
  writeFileSync(logPath, live.map((l) => `${l}\r\n`).join(''))
  for (const l of ledgers) writeFileSync(join(logs, FACTION_LEDGER_DIR, ledgerFileName(l.segment)), JSON.stringify(l))
  return logPath
}

const ARCHIVED = [
  line('10:00:00', 'You are hungry.'),
  line('10:05:00', adj('Heretics', -5)),
  line('10:06:00', adj('Heretics', -5)),
  line('10:07:00', best('Ring of Scale'))
]

test('an archived stretch after the dump is joined to the live log, and the window reaches the dump', async () => {
  const logPath = install([line('11:00:00', 'You are hungry.'), line('11:01:00', adj('Heretics', -2))], [ledgerOf(ARCHIVED, 'seg-1')])
  const r = await readFactionEvidence(logPath, at('10:05:30'))
  assert.ok(r)
  assert.equal(r.complete, true)
  const by = new Map(r.rows.map((x) => [x.name, x]))
  assert.deepEqual(by.get('Heretics'), { name: 'Heretics', cap: null, sum: -7, hits: 2 })
  assert.equal(by.get('Ring of Scale')?.cap, 'high')
})

test('a dump older than every archive is not complete: the lines before the first archive are gone', async () => {
  const logPath = install([line('11:00:00', 'You are hungry.')], [ledgerOf(ARCHIVED, 'seg-1')])
  const r = await readFactionEvidence(logPath, at('09:00:00'))
  assert.equal(r?.complete, false)
})

test('with no ledger the reader is what it was: an untruncated live log is complete', async () => {
  const logPath = install([line('11:00:00', adj('Heretics', 1))], [])
  const r = await readFactionEvidence(logPath, at('09:00:00'))
  assert.equal(r?.complete, true)
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: 1, hits: 1 }])
})

test('a ledger of another character, or one that does not parse, is skipped', () => {
  const logPath = install([], [ledgerOf(ARCHIVED, 'seg-mine'), ledgerOf(ARCHIVED, 'seg-other', 'eqlog_Someone_else.txt')])
  writeFileSync(join(logPath, '..', FACTION_LEDGER_DIR, 'broken.factions.json'), '{ not json')
  assert.deepEqual(readLedgers(logPath).map((l) => l.segment), ['seg-mine'])
})

test('a backup of the live log beside the live log counts nothing twice', async () => {
  const live = [line('10:00:00', 'You are hungry.'), line('10:05:00', adj('Heretics', -5))]
  const logPath = install(live, [ledgerOf(live, 'backup')])
  const r = await readFactionEvidence(logPath, at('09:00:00'))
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

test('a live log just archived (empty, or not yet recreated) still reads the ledgers', async () => {
  const logPath = install([], [ledgerOf(ARCHIVED, 'seg-1')])
  const empty = await readFactionEvidence(logPath, at('10:05:30'))
  assert.equal(empty?.complete, true)
  assert.deepEqual(empty?.rows.find((x) => x.name === 'Heretics'), { name: 'Heretics', cap: null, sum: -5, hits: 1 })
  rmSync(logPath)
  const missing = await readFactionEvidence(logPath, at('10:05:30'))
  assert.deepEqual(missing, empty)
})

test('with neither a live log nor a ledger there is nothing to report', async () => {
  const logPath = install([], [])
  assert.equal(await readFactionEvidence(logPath, at('09:00:00')), null)
})

test('the recent tally reads the live log from its own start, whatever the dump age, and only when asked', async () => {
  const logPath = install(
    [line('11:00:00', adj('Heretics', -2)), line('11:20:00', adj('Heretics', -3)), line('11:21:00', best('Ring of Scale'))],
    []
  )
  // The dump was written after every line: nothing corrects it, yet the last half hour still moved.
  const r = await readFactionEvidence(logPath, at('12:00:00'), at('11:10:00'))
  assert.ok(r)
  assert.deepEqual(r.rows, [])
  assert.equal(r.recentFromMs, at('11:10:00'))
  assert.deepEqual(r.recent, [
    { name: 'Heretics', hits: 1, net: -3, lastTs: at('11:20:00') },
    { name: 'Ring of Scale', hits: 1, net: 0, lastTs: at('11:21:00') }
  ])
  assert.equal((await readFactionEvidence(logPath, at('12:00:00')))?.recent, undefined)
})

const KERRA_ARCHIVED = [
  line('10:00:00', 'You are hungry.'),
  line('10:50:00', adj('Kerra Isle', 5)),
  line('10:55:00', adj('Kerra Isle', 5))
]

test('the recent tally reaches into an archive ledger, so a restart after play still shows what moved', async () => {
  const logPath = install(
    [line('11:00:00', 'You are hungry.'), line('11:01:00', adj('Kerra Isle', 5))],
    [ledgerOf(KERRA_ARCHIVED, 'seg-1')]
  )
  const r = await readFactionEvidence(logPath, at('12:00:00'), at('10:45:00'))
  assert.deepEqual(r?.recent, [{ name: 'Kerra Isle', hits: 3, net: 15, lastTs: at('11:01:00') }])
  // A ledger line before the window is left out; one in the window's first second is in.
  const later = await readFactionEvidence(logPath, at('12:00:00'), at('10:52:00'))
  assert.deepEqual(later?.recent, [{ name: 'Kerra Isle', hits: 2, net: 10, lastTs: at('11:01:00') }])
  const onTheSecond = await readFactionEvidence(logPath, at('12:00:00'), at('10:50:00'))
  assert.equal(onTheSecond?.recent?.[0]?.hits, 3)
})

test('a log just archived (empty, or not yet recreated) still answers the recent window', async () => {
  const logPath = install([], [ledgerOf(KERRA_ARCHIVED, 'seg-1')])
  const want = [{ name: 'Kerra Isle', hits: 2, net: 10, lastTs: at('10:55:00') }]
  const empty = await readFactionEvidence(logPath, at('12:00:00'), at('10:45:00'))
  assert.equal(empty?.recentFromMs, at('10:45:00'))
  assert.deepEqual(empty?.recent, want)
  rmSync(logPath)
  const missing = await readFactionEvidence(logPath, at('12:00:00'), at('10:45:00'))
  assert.deepEqual(missing?.recent, want)
  // Not asked for, not tallied: the report is what it was.
  assert.equal((await readFactionEvidence(logPath, at('12:00:00')))?.recent, undefined)
})

// The dump's mtime carries milliseconds; a log line carries whole seconds. So a line stamped in the
// dump's own second may be older or newer than the dump, and only the game's receipt line says which.
const DUMP_DONE = 'Outputfile Complete: Primitive_freeport-WAR-Factions.txt'

test('in the dump second, a faction line after the game says the dump is done counts', async () => {
  const logPath = install(
    [line('10:00:00', adj('Test Faction', 5)), line('10:00:00', DUMP_DONE), line('10:00:00', adj('Test Faction', 7))],
    []
  )
  const r = await readFactionEvidence(logPath, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [{ name: 'Test Faction', cap: null, sum: 7, hits: 1 }])
})

test('in the dump second, with no receipt line the order is unknown and the second is left out', async () => {
  const logPath = install([line('10:00:00', adj('Test Faction', 5)), line('10:00:01', adj('Other Faction', 1))], [])
  const r = await readFactionEvidence(logPath, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [{ name: 'Other Faction', cap: null, sum: 1, hits: 1 }])
})

test('in the dump second, a faction line before the receipt is in the dump already and is not added again', async () => {
  const logPath = install([line('10:00:00', adj('Test Faction', 5)), line('10:00:00', DUMP_DONE)], [])
  const r = await readFactionEvidence(logPath, at('10:00:00') + 700)
  assert.deepEqual(r?.rows, [])
})

test('only the faction dump receipt of that second opens it: another dump, an older one, or chat does not', async () => {
  const after = line('10:00:00', adj('Test Faction', 7))
  for (const notIt of [
    line('10:00:00', 'Outputfile Complete: Primitive_freeport-Inventory.txt'),
    line('09:59:59', DUMP_DONE),
    line('10:00:00', `You say, '${DUMP_DONE}'`)
  ]) {
    const r = await readFactionEvidence(install([notIt, after], []), at('10:00:00') + 700)
    assert.deepEqual(r?.rows, [], notIt)
  }
})

test('a backup of the live log counts nothing twice in the recent tally', async () => {
  const live = [line('10:00:00', 'You are hungry.'), line('10:05:00', adj('Heretics', -5))]
  const logPath = install(live, [ledgerOf(live, 'backup')])
  const r = await readFactionEvidence(logPath, at('12:00:00'), at('09:00:00'))
  assert.deepEqual(r?.recent, [{ name: 'Heretics', hits: 1, net: -5, lastTs: at('10:05:00') }])
})

// ---- a live log past the tail (archive audit 2026-11-29, #9) ------------------------------------
// The tail is the log's last bytes; once it starts after the dump, the live log's lines between the
// dump and the tail are read from the dump's place (bisection on the stamps, streamed), so nothing
// after the dump is skipped, and a ledger counts toward "complete" only behind a read of the whole
// live log. The caps are shrunk so a 3 MB log stands in for one past 32 MB.

const clock = (sec: number): string => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}
const FILLER = 'You slash a gnoll for 137 points of damage. Fillerfillerfillerfillerfiller.'
/** About 3 MB from 01:00:00, one line a second, a Heretics hit every 600 s and the given lines at their second. */
function bigLog(extra = new Map<number, string>()): string[] {
  const out: string[] = []
  for (let sec = 3600; sec < 3600 + 32_000; sec++) {
    out.push(line(clock(sec), sec % 600 === 0 ? adj('Heretics', -1) : FILLER))
    const more = extra.get(sec)
    if (more !== undefined) out.push(line(clock(sec), more))
  }
  return out
}
const SMALL = { tail: 64 * 1024, head: 480 * 1024 * 1024 }
const WHOLE = { tail: 1024 * 1024 * 1024, head: 0 }

test('a live log past the tail: the lines between the dump and the tail are read, and the window says complete', async () => {
  const logPath = install(bigLog(), [])
  const since = at('06:00:00') // about 1.8 MB into the log: the bisection, less its 1 MB back-off, starts past byte 0
  const cut = await readFactionEvidence(logPath, since, undefined, SMALL)
  const whole = await readFactionEvidence(logPath, since, undefined, WHOLE)
  assert.equal(cut?.complete, true)
  assert.deepEqual(cut?.rows, whole?.rows)
  // 06:10 .. 09:50 every 600 s: 23 hits, not the tail's few.
  assert.deepEqual(cut?.rows, [{ name: 'Heretics', cap: null, sum: -23, hits: 23 }])
})

test('the dump-second receipt before the tail still opens that second', async () => {
  const lines = bigLog(new Map([[3 * 3600 + 5, DUMP_DONE]]))
  const receipt = lines.indexOf(line('03:00:05', DUMP_DONE))
  lines.splice(receipt, 0, line('03:00:05', adj('Before Faction', 5)))
  lines.splice(receipt + 2, 0, line('03:00:05', adj('After Faction', 3)))
  const r = await readFactionEvidence(install(lines, []), at('03:00:05') + 700, undefined, SMALL)
  assert.equal(r?.rows.find((x) => x.name === 'After Faction')?.sum, 3)
  assert.equal(r?.rows.find((x) => x.name === 'Before Faction'), undefined, 'in the dump already')
})

test('a dump older than the live log: the whole live log is read, and the ledgers before it carry the window to the dump', async () => {
  const logPath = install(bigLog(), [ledgerOf([line('00:10:00', 'You are hungry.'), line('00:20:00', adj('Heretics', -5))], 'seg-1')])
  const r = await readFactionEvidence(logPath, at('00:15:00'), undefined, SMALL)
  assert.equal(r?.complete, true)
  // The ledger's -5, then every live hit 01:00 .. 09:50 (54 of them).
  assert.deepEqual(r?.rows, [{ name: 'Heretics', cap: null, sum: -59, hits: 55 }])
})

test('a read its cap cuts is not complete, though a ledger before the live log reaches the dump', async () => {
  const logPath = install(bigLog(), [ledgerOf([line('00:10:00', 'You are hungry.'), line('00:20:00', adj('Heretics', -5))], 'seg-1')])
  const r = await readFactionEvidence(logPath, at('00:15:00'), undefined, { tail: 64 * 1024, head: 256 * 1024 })
  assert.equal(r?.complete, false, 'the live log between the ledger and the read is unread')
})

test('withLedgers: a live read that did not begin at the live log start is complete only on its own', () => {
  const ledger = ledgerOf([line('00:10:00', 'You are hungry.'), line('00:20:00', adj('Heretics', -5))], 'seg-1')
  const live = { events: [], windowStartTs: at('05:00:00'), liveComplete: false }
  assert.equal(withLedgers([ledger], { ...live, liveWhole: false }, at('00:15:00')).complete, false)
  assert.equal(withLedgers([ledger], { ...live, liveWhole: true }, at('00:15:00')).complete, true)
})
