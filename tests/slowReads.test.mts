// The slow-read log (slowReads.ts): what a tester can send when the app feels slow (owner, 2026-10-20).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appendSlowReads, createSlowReads, engineStretchLines, engineTurnsLine, SLOW_READ_MS } from '../src/main/dataServer/slowReads'

const AT = new Date('2026-10-20T21:40:00.000Z')

test('fast served reads write nothing; slow and unserved ones are tallied per op, once', () => {
  const t = createSlowReads()
  t.record({ op: 'module.snapshot', ms: 3 })
  assert.deepEqual(t.drain(AT), [])
  t.record({ op: 'combat.snapshot', ms: SLOW_READ_MS + 100 })
  t.record({ op: 'combat.snapshot', ms: 1840 })
  t.record({ op: 'combat.snapshot', ms: 2001, unserved: 'the engine did not answer in time' })
  t.record({ op: 'combat.snapshot', ms: 0, unserved: 'the engine is still folding' })
  t.record({ op: 'module.snapshot', ms: 900 })
  assert.deepEqual(t.drain(AT), [
    '2026-10-20T21:40:00.000Z combat.snapshot: 2 slow, 2 unserved (the engine did not answer in time ×1, the engine is still folding ×1) (max 2001 ms)',
    '2026-10-20T21:40:00.000Z module.snapshot: 1 slow (max 900 ms)'
  ])
  assert.deepEqual(t.drain(AT), [], 'a drain empties the tally')
})

test('the file is appended to, and moved aside once it passes its cap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'slowreads-'))
  try {
    appendSlowReads(dir, [])
    assert.equal(existsSync(join(dir, 'slow-reads.log')), false, 'nothing to say writes no file')
    appendSlowReads(dir, ['a', 'b'])
    assert.equal(readFileSync(join(dir, 'slow-reads.log'), 'utf8'), 'a\nb\n')
    writeFileSync(join(dir, 'slow-reads.log'), 'x'.repeat(300 * 1024))
    appendSlowReads(dir, ['c'])
    assert.equal(readFileSync(join(dir, 'slow-reads.log'), 'utf8'), 'c\n')
    assert.ok(existsSync(join(dir, 'slow-reads.old.log')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a module read is tallied per module, with the slowest read split and the largest reply', () => {
  const t = createSlowReads()
  t.record({ op: 'module.snapshot', module: 'gaps', ms: 1700, mergeMs: 140, chars: 2 * 1024 * 1024 })
  t.record({ op: 'module.snapshot', module: 'gaps', ms: 600, chars: 300 * 1024 })
  // Main's own part counts toward slow: 400 ms waiting and 200 ms merging is a slow read.
  t.record({ op: 'module.snapshot', module: 'kills', ms: 400, mergeMs: 200 })
  t.record({ op: 'module.snapshot', module: 'loot', ms: 300, mergeMs: 100 })
  assert.deepEqual(t.drain(AT), [
    '2026-10-20T21:40:00.000Z module.snapshot (gaps): 2 slow (max 1840 ms: engine 1700, merge 140; reply up to 2.0 MB)',
    '2026-10-20T21:40:00.000Z module.snapshot (kills): 1 slow (max 600 ms: engine 400, merge 200)'
  ])
})

test('the engine busy stretches ride along, when it said anything about them', () => {
  assert.equal(engineTurnsLine(AT, null), null)
  assert.equal(engineTurnsLine(AT, undefined), null)
  assert.equal(
    engineTurnsLine(AT, { timed: 900, over100Ms: 7, over250Ms: 3, over1000Ms: 1, maxMs: 1210, drain: 1, tick: 5, asks: 1, serve: 0 }),
    '2026-10-20T21:40:00.000Z engine stretches: 900 timed, 7 of 100 ms or more (250 ms+ 3, 1 s+ 1; by phase: drain 1, tick 5, asks 1, serve 0), longest 1210 ms'
  )
})

test("each engine stretch of a second or more is its own line at its own time, written once (owner's app logs, 2026-12-05)", () => {
  const base = { timed: 900, over100Ms: 3, over250Ms: 2, over1000Ms: 2, maxMs: 1335, drain: 0, tick: 1, asks: 1, serve: 0 }
  const save = { atMs: Date.parse('2026-12-05T23:22:26.592Z'), ms: 1335, phase: 'tick', drainMs: 20, tickMs: 1300, asksMs: 10, serveMs: 5, lines: 42, savedWeight: 3.4 * 1024 * 1024, asks: 3, slowestAsk: 'module.snapshot (gaps)', slowestAskMs: 9 }
  const read = { atMs: save.atMs + 30_000, ms: 1210, phase: 'asks', drainMs: 0, tickMs: 0, asksMs: 1200, serveMs: 10, lines: 0, savedWeight: 0, asks: 1, slowestAsk: 'combat.snapshot', slowestAskMs: 1198 }
  assert.deepEqual(engineStretchLines(null, 0), { lines: [], last: 0 })
  assert.deepEqual(engineStretchLines(base, 0), { lines: [], last: 0 }, 'an engine that lists none')
  const first = engineStretchLines({ ...base, noted: [save, read] }, Number.NEGATIVE_INFINITY)
  assert.deepEqual(first.lines, [
    '2026-12-05T23:22:26.592Z engine stretch 1335 ms, mostly tick (drain 20, tick 1300, asks 10, serve 5): read 42 lines, state save wrote 3.4 MB, 3 asks (slowest module.snapshot (gaps) 9 ms)',
    '2026-12-05T23:22:56.592Z engine stretch 1210 ms, mostly asks (drain 0, tick 0, asks 1200, serve 10): 1 ask (slowest combat.snapshot 1198 ms)'
  ])
  assert.equal(first.last, read.atMs)
  // A minute later the engine still lists both, and a third: only the third is written.
  const third = { ...read, atMs: read.atMs + 60_000, phase: 'drain', drainMs: 1190, asksMs: 0, lines: 18_000, asks: 0, slowestAsk: undefined, slowestAskMs: undefined }
  const next = engineStretchLines({ ...base, noted: [save, read, third] }, first.last)
  assert.deepEqual(next.lines, ['2026-12-05T23:23:56.592Z engine stretch 1210 ms, mostly drain (drain 1190, tick 0, asks 0, serve 10): read 18000 lines'])
})
