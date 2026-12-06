// The drop upload's state on disk since 2026-12-05 (src/main/dropObs/state.ts, THREE FILES): the whole
// file written on a player's action and every COMPACT_AFTER_IDS delivered IDs, the delivered IDs since
// then appended, the rest in a small step file. THE LAW: what `loadState` reads back is the state that
// was saved, whichever way it was saved, and an ID the wiki took is never lost. Also the drain's held
// booked-ID set (drain.ts `bookedIds`), which tops itself up instead of counting 69,000 IDs a call.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { COMPACT_AFTER_IDS, defaultState, loadState, loadStateAndMark, saveState, saveStep, type ObsState } from '../src/main/dropObs/state'
import { bookedIds, bookReceipt } from '../src/main/dropObs/drain'
import type { ObservationBatch } from '../src/main/dropObs/events'

const T0 = Date.parse('2026-12-05T12:00:00.000Z')
const id = (n: number): string => `eqc-${n.toString(16).padStart(40, '0')}`
const batch = (ids: string[]): ObservationBatch => ({ schemaVersion: 1, batchId: `eqcb-${ids[0] ?? 'x'}`, clientVersion: 'v', events: ids.map((i) => ({ id: i, kind: 'kill', observedAt: '2026-12-05T11:00:00.000Z', server: 's', zone: 'z', npc: 'a rat', quantity: 1, instance: 'normal', sourceKind: 'kill-line' })) })

function withDir(run: (file: string, dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-dropobs-files-'))
  try {
    run(join(dir, 'wiki-observations.json'), dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const signedIn = (): ObsState => ({ ...defaultState(), enabled: true, username: 'A@b', passwordEnc: 'x', signedInAs: 'A', delivered: [id(1), id(2)] })

test('A DRAIN SAVE leaves the whole file alone: the new IDs are appended, the rest goes in the step file, and the load is the state', () => {
  withDir((file, dir) => {
    const s = signedIn()
    let mark = saveState(file, s)
    const whole = readFileSync(file, 'utf8')
    s.inFlight = batch([id(3), id(4)])
    s.lastSubmitAt = T0
    mark = saveStep(file, s, mark)
    s.delivered.push(id(3), id(4))
    s.inFlight = null
    s.recentBatches = [{ id: 'eqcb-1', at: T0 }]
    s.kept[id(5)] = { code: 'conflict', observedAt: '2026-12-05T11:00:00.000Z', npc: 'a rat', item: 'Bone Chips' }
    mark = saveStep(file, s, mark)
    assert.equal(readFileSync(file, 'utf8'), whole, 'the whole file is not rewritten')
    assert.deepEqual(readdirSync(dir).sort(), ['wiki-observations.delivered.txt', 'wiki-observations.json', 'wiki-observations.step.json'])
    assert.equal(readFileSync(join(dir, 'wiki-observations.delivered.txt'), 'utf8'), `${id(3)}\n${id(4)}\n`)
    assert.ok(!readFileSync(join(dir, 'wiki-observations.step.json'), 'utf8').includes(id(1)), 'no delivered IDs in the step file')
    assert.deepEqual(loadState(file), s)
    assert.equal(mark.count, 4)
  })
})

test('A PLAYER ACTION writes the whole file and clears the other two; an older build reads that file as before', () => {
  withDir((file, dir) => {
    const s = signedIn()
    const mark = saveState(file, s)
    s.delivered.push(id(3))
    saveStep(file, s, mark)
    assert.ok(readdirSync(dir).includes('wiki-observations.delivered.txt'))
    s.manual = true
    saveState(file, s)
    assert.deepEqual(readdirSync(dir), ['wiki-observations.json'])
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    assert.deepEqual(raw.delivered, [id(1), id(2), id(3)])
    assert.equal(raw.manual, true)
    assert.equal(typeof raw.base, 'string')
    assert.deepEqual(loadState(file), s)
  })
})

test('COMPACTION: past COMPACT_AFTER_IDS appended IDs the whole file is written again', () => {
  withDir((file, dir) => {
    const s = signedIn()
    let mark = saveState(file, s)
    for (let i = 0; i < COMPACT_AFTER_IDS; i++) s.delivered.push(id(100 + i))
    mark = saveStep(file, s, mark)
    assert.equal(mark.appended, COMPACT_AFTER_IDS)
    assert.ok(readdirSync(dir).includes('wiki-observations.delivered.txt'))
    s.delivered.push(id(99_999))
    mark = saveStep(file, s, mark)
    assert.equal(mark.appended, 0)
    assert.deepEqual(readdirSync(dir), ['wiki-observations.json'])
    assert.deepEqual(loadState(file), s)
  })
})

test('A CRASH BETWEEN THE APPEND AND THE STEP FILE keeps the delivered IDs and the batch in flight (it is resent; the wiki answers duplicates)', () => {
  withDir((file, dir) => {
    const s = signedIn()
    let mark = saveState(file, s)
    s.inFlight = batch([id(3)])
    mark = saveStep(file, s, mark)
    // The receipt booked in memory, the append written, then the process died before the step file.
    appendFileSync(join(dir, 'wiki-observations.delivered.txt'), `${id(3)}\n`)
    const back = loadState(file)
    assert.deepEqual(back.delivered, [id(1), id(2), id(3)])
    assert.deepEqual(back.inFlight, batch([id(3)]))
    assert.equal(mark.count, 2)
  })
})

test('A TORN LAST LINE is not read; a repeated or blank line adds nothing', () => {
  withDir((file, dir) => {
    const s = signedIn()
    const mark = saveState(file, s)
    s.delivered.push(id(3))
    saveStep(file, s, mark)
    appendFileSync(join(dir, 'wiki-observations.delivered.txt'), `\n${id(1)}\n${id(3)}\neqc-0000`)
    assert.deepEqual(loadState(file).delivered, [id(1), id(2), id(3)])
  })
})

test('A WHOLE FILE NEWER THAN THE STEP FILE (an older build wrote it, or a compaction died half way) wins; appended IDs are still kept', () => {
  withDir((file, dir) => {
    const s = signedIn()
    const mark = saveState(file, s)
    s.delivered.push(id(3))
    s.inFlight = batch([id(4)])
    saveStep(file, s, mark)
    // An older build: the whole state, no stamp, its own newer fields.
    const older: ObsState = { ...signedIn(), manual: true, delivered: [id(1), id(2), id(7)] }
    writeFileSync(file, JSON.stringify(older))
    const back = loadStateAndMark(file)
    assert.equal(back.state.manual, true)
    assert.equal(back.state.inFlight, null, 'the stale step file is not read')
    assert.deepEqual(back.state.delivered, [id(1), id(2), id(7), id(3)])
    assert.equal(back.mark.base, '')
    // The next drain save cannot continue an unstamped file: it writes the whole state.
    const after = saveStep(file, back.state, back.mark)
    assert.notEqual(after.base, '')
    assert.deepEqual(readdirSync(dir), ['wiki-observations.json'])
    assert.deepEqual(loadState(file), back.state)
    assert.ok(statSync(file).size > 0)
  })
})

test('A REPLACED OR SHORTER delivered list is written whole, never appended', () => {
  withDir((file, dir) => {
    const s = signedIn()
    const mark = saveState(file, s)
    const replaced: ObsState = { ...s, delivered: [id(9)] }
    saveStep(file, replaced, mark)
    assert.deepEqual(readdirSync(dir), ['wiki-observations.json'])
    assert.deepEqual(loadState(file), replaced)
  })
})

test('A SEEDED WALK of drain saves and player saves reads back as the state after every save', () => {
  withDir((file) => {
    let seed = 1205
    const rand = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed % n
    }
    const s = signedIn()
    let mark = loadStateAndMark(file).mark
    let next = 10
    for (let step = 0; step < 300; step++) {
      const roll = rand(10)
      if (roll < 4) for (let k = rand(150); k > 0; k--) s.delivered.push(id(next++))
      else if (roll < 5) s.kept[id(next++)] = { code: 'eoz-invalid-batch', observedAt: '2026-12-05T11:00:00.000Z', npc: 'a rat', item: '' }
      else if (roll < 7) s.inFlight = rand(2) === 0 ? null : batch([id(next++)])
      else s.nextAttemptAt = T0 + rand(100_000)
      mark = rand(12) === 0 ? saveState(file, s) : saveStep(file, s, mark)
      assert.deepEqual(loadState(file), s, `save ${String(step)}`)
    }
  })
})

test('BOOKED IDS: the held set tops itself up as receipts book, and equals a fresh count every time', () => {
  const s: ObsState = { ...defaultState(), delivered: [id(1), id(2)] }
  const fresh = (st: ObsState): Set<string> => new Set([...st.delivered, ...Object.keys(st.kept)])
  const first = bookedIds(s)
  assert.deepEqual(new Set(first), fresh(s))
  bookReceipt(s, batch([id(3), id(4), id(5)]), { batchId: 'eqcb-x', account: { name: 'A', id: 1 }, accepted: [id(3)], duplicates: [id(4)], conflicts: [id(5)], rejected: [] } as never)
  const second = bookedIds(s)
  assert.equal(second, first, 'the same set, topped up')
  assert.deepEqual(new Set(second), fresh(s))
  // A replaced list (a reload) counts again from nothing.
  const reloaded: ObsState = { ...s, delivered: [id(9)] }
  assert.deepEqual(new Set(bookedIds(reloaded)), fresh(reloaded))
  s.delivered.length = 1
  assert.deepEqual(new Set(bookedIds(s)), fresh(s), 'a shorter list on the same state counts again')
})
