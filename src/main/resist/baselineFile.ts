// baselineFile.ts — the committed resist baseline's PACKED form, and the one way back to rows.
//
// WHY PACKED (efficiency review 2026-12-03, "resistBaseline.json"). The file is 4,016 rows of the
// same 14 keys: the key names were most of its 969 kB, and two of the fields say nothing at all
// (`firstTs` and `lastTs` are 0 on every baseline row: the file is a snapshot, and the store dates
// its rows by `frozenAt`). Packed as tuples it is ~397 kB, shipped in every install and parsed on
// first use (data/corpusFiles.ts).
//
// THE ROWS AFTER `unpackBaseline` ARE THE ROWS THE FILE HELD BEFORE, key order included. Checked
// once, when the file was packed (2026-12-03): the unpacked ledger deep-equals the row-object file
// it replaced and re-serializes to the same bytes. tests/resistBaselineFile.test.mts pins the
// round trip on the committed file and on one row of each of the four layouts the old file had.
// `packBaseline` is the other direction, for whoever regenerates the baseline: it REFUSES a row it
// could not restore exactly (a non-zero timestamp, a key this format does not carry), so a new
// field cannot be dropped in silence.

import type { ResistLedger, ResistRow } from '../../shared/resistTypes'

/** The keys every row states, in the order the row objects carried them. */
const COLUMNS = [
  'mobKey',
  'spellKey',
  'family',
  'casterKind',
  'casterLevel',
  'mobLevel',
  'debuffs',
  'rank',
  'overchannel',
  'resist',
  'land',
  'dmg'
] as const

/** The keys only some rows carry: a trailing object on those rows, restored right after
 *  `overchannel`, where the row objects had them. */
const OPTIONAL = ['casterClasses', 'mobLevelLo', 'mobLevelHi'] as const

/** Where the optional keys go back in: after this many leading columns. */
const OPTIONAL_AT = COLUMNS.indexOf('overchannel') + 1

/** Stated on no packed row: 0 on every baseline row, restored as 0. */
const ZERO = ['firstTs', 'lastTs'] as const

/** One packed row: the columns in order, then the optional keys when the row has any. */
type PackedRow = unknown[]

/** The committed file (`src/main/data/resistBaseline.json`). */
export interface PackedResistBaseline extends Omit<ResistLedger, 'sources'> {
  sources: { key: string; columns: readonly string[]; rows: PackedRow[] }[]
}

function unpackRow(row: PackedRow): ResistRow {
  const out: Record<string, unknown> = {}
  COLUMNS.forEach((col, i) => {
    if (i === OPTIONAL_AT) Object.assign(out, row[COLUMNS.length])
    out[col] = row[i]
  })
  for (const key of ZERO) out[key] = 0
  return out as unknown as ResistRow
}

/** The packed file → the ledger the store seeds from, every row an object again. A file whose
 *  column list is not this module's is refused rather than read into the wrong keys. */
export function unpackBaseline(file: PackedResistBaseline): ResistLedger {
  const { sources, ...head } = file
  for (const s of sources) {
    if (s.columns.join() !== COLUMNS.join()) throw new Error(`resist baseline: unknown columns ${s.columns.join()}`)
  }
  return { ...head, sources: sources.map((s) => ({ key: s.key, rows: s.rows.map(unpackRow) })) }
}

function packRow(row: ResistRow): PackedRow {
  const known = new Set<string>([...COLUMNS, ...OPTIONAL, ...ZERO])
  const r = row as unknown as Record<string, unknown>
  for (const key of Object.keys(r)) if (!known.has(key)) throw new Error(`resist baseline: no packed column for "${key}"`)
  for (const key of ZERO) if (r[key] !== 0) throw new Error(`resist baseline: ${key} is ${String(r[key])}, not 0`)
  const out: PackedRow = COLUMNS.map((col) => r[col])
  const extra: Record<string, unknown> = {}
  for (const key of OPTIONAL) if (key in r) extra[key] = r[key]
  if (Object.keys(extra).length > 0) out.push(extra)
  return out
}

/** The ledger → the packed file. Throws on a row `unpackBaseline` could not give back exactly. */
export function packBaseline(ledger: ResistLedger): PackedResistBaseline {
  const { sources, ...head } = ledger
  return { ...head, sources: sources.map((s) => ({ key: s.key, columns: COLUMNS, rows: s.rows.map(packRow) })) }
}
