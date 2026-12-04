// The committed resist baseline is PACKED as tuples (src/main/resist/baselineFile.ts, efficiency
// review 2026-12-03). The rows the store seeds from must be exactly the row objects the file held
// before: checked against the old file once, when it was packed; pinned here as a round trip over
// the committed file and over one row of each of the four key layouts the old file had.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { packBaseline, unpackBaseline, type PackedResistBaseline } from '../src/main/resist/baselineFile'
import type { ResistLedger } from '../src/shared/resistTypes'

const PATH = join(import.meta.dirname, '..', 'src', 'main', 'data', 'resistBaseline.json')
const FILE = JSON.parse(readFileSync(PATH, 'utf8')) as PackedResistBaseline

const head = { mobKey: 'a ghoul', spellKey: 'flame shock', family: 'cast', casterKind: 'self', casterLevel: 25, mobLevel: null, debuffs: '', rank: 0, overchannel: false }
const tail = { resist: 1, land: 2, dmg: { '39': 1 }, firstTs: 0, lastTs: 0 }
/** One row of each layout the row-object file held, keys in the order it held them. */
const LAYOUTS = [
  { ...head, ...tail },
  { ...head, mobLevelLo: 39, mobLevelHi: 43, ...tail },
  { ...head, casterClasses: 1, mobLevelLo: 39, mobLevelHi: 43, ...tail },
  { ...head, casterClasses: 1, ...tail }
]
const ledgerOf = (rows: object[]): ResistLedger =>
  ({ schema: FILE.schema, frozenAt: FILE.frozenAt, sources: [{ key: 'baseline', rows }] }) as unknown as ResistLedger

test('the committed file is packed, and packing its rows again gives the same file', () => {
  assert.ok(Array.isArray(FILE.sources[0].rows[0]), 'rows are tuples on disk')
  assert.deepEqual(packBaseline(unpackBaseline(FILE)), FILE)
})

test('every unpacked row is a whole row object, with the two snapshot timestamps at 0', () => {
  const rows = unpackBaseline(FILE).sources[0].rows
  assert.equal(rows.length, FILE.sources[0].rows.length)
  for (const row of rows) {
    assert.equal(typeof row.mobKey, 'string')
    assert.equal(row.firstTs, 0)
    assert.equal(row.lastTs, 0)
  }
})

test('each old row layout comes back identical, key order included', () => {
  const ledger = ledgerOf(LAYOUTS)
  const back = unpackBaseline(JSON.parse(JSON.stringify(packBaseline(ledger))) as PackedResistBaseline)
  assert.deepStrictEqual(back, ledger)
  assert.equal(JSON.stringify(back), JSON.stringify(ledger))
})

test('a row the packed form could not give back exactly is refused, never dropped', () => {
  assert.throws(() => packBaseline(ledgerOf([{ ...LAYOUTS[0], week: '2026-W49' }])), /no packed column for "week"/)
  assert.throws(() => packBaseline(ledgerOf([{ ...LAYOUTS[0], lastTs: 5 }])), /lastTs is 5/)
  assert.throws(() => unpackBaseline({ ...FILE, sources: [{ ...FILE.sources[0], columns: ['mobKey'] }] }), /unknown columns/)
})
