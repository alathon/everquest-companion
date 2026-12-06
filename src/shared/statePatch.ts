// shared/statePatch.ts — WHAT CHANGED BETWEEN TWO SAVES OF ONE JSON STATE, as a patch a reader
// applies to the first to get the second (the Gaps save's journal, main/gapsSavedFile.ts).
//
// A state is cut into ITEMS two levels down, and an item is the unit of change: a top-level array's
// elements (the loot list), and for a top-level object each key's value cut the same way once more
// (`gaps.rows` elements, `kills.mobs` entries). An item whose JSON text did not move is not written
// again: the new list says "items 0 to 8638 of the old one" and then holds only what is new or
// changed. A changed item of NESTED_MIN characters or more (a quest thread with its steps) is itself
// patched the same way against the item it replaces, when that is shorter than writing it again.
//
// The writer keeps the last state's item texts (`indexState`) and compares texts, never values, so
// a patch rebuilds exactly the JSON the writer was handed: the same items in the same order, the
// same object keys in the same order (`tests/gapsSavedFile.test.mts` holds it to the byte).
//
//   ModulePatch := {"=": value}                 the whole value, written again
//                | {"a": Piece[]}               an array, rebuilt from pieces
//                | {"e": Piece[]}               an object's entries, rebuilt from pieces
//                | {"o": {key: Part}, "k"?: []} an object, the named keys patched; "k" is the whole
//                                               key list when it moved
//   Part        := {"=": value} | {"a": Piece[]} | {"e": Piece[]}
//   Piece       := [from, n]                    n items of the old list from `from`, in order
//                | {"v": item}                  one new item (an entry is `[key, value]`)
//                | {"d": [from, ModulePatch]}   the old item at `from` (an entry: its value) patched
//
// PURE, NO IMPORTS: main's writer and reader and the node tests load it alike.

type Json = unknown

/** A changed item this long or longer is patched against the item it replaces, not written again. */
export const NESTED_MIN = 2048

/** One level of a state as the writer last wrote it: each item's JSON text, in order. */
type Level =
  | { kind: 'array'; items: string[] }
  /** An object's entries: its keys, and each value's JSON text, in order. */
  | { kind: 'object'; keys: string[]; vals: string[] }
  | { kind: 'whole'; text: string }

/** A state's index: its own level, and for an object the level of each key's value. */
export type StateIndex =
  | { kind: 'array'; items: string[] }
  | { kind: 'object'; keys: string[]; parts: Map<string, Level> }
  | { kind: 'whole'; text: string }

export type Piece = [number, number] | { v: Json } | { d: [number, ModulePatch] }
export type Part = { '=': Json } | { a: Piece[] } | { e: Piece[] }
export type ModulePatch = Part | { o: Record<string, Part>; k?: string[] }

const isPlainObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

/** JSON.stringify's text for an array element: `undefined` and functions are `null` there. */
function elementText(v: unknown): string {
  return JSON.stringify(v) ?? 'null'
}

function levelOf(v: unknown): Level {
  if (Array.isArray(v)) return { kind: 'array', items: v.map(elementText) }
  if (isPlainObject(v)) {
    const keys: string[] = []
    const vals: string[] = []
    for (const [k, x] of Object.entries(v)) {
      const t = JSON.stringify(x)
      // JSON.stringify leaves such a key out of the object; so does the index.
      if (t === undefined) continue
      keys.push(k)
      vals.push(t)
    }
    return { kind: 'object', keys, vals }
  }
  return { kind: 'whole', text: elementText(v) }
}

/** The index of a state about to be written (whole or as a patch). */
export function indexState(state: unknown): StateIndex {
  if (Array.isArray(state)) return { kind: 'array', items: state.map(elementText) }
  if (isPlainObject(state)) {
    const keys: string[] = []
    const parts = new Map<string, Level>()
    for (const [k, x] of Object.entries(state)) {
      if (x === undefined || typeof x === 'function') continue
      keys.push(k)
      parts.set(k, levelOf(x))
    }
    return { kind: 'object', keys, parts }
  }
  return { kind: 'whole', text: elementText(state) }
}

function levelText(l: Level): string {
  if (l.kind === 'array') return `[${l.items.join(',')}]`
  if (l.kind === 'object') return `{${l.keys.map((k, i) => `${JSON.stringify(k)}:${l.vals[i]}`).join(',')}}`
  return l.text
}

/** The state's JSON text, built from its index: what `JSON.stringify(state)` gives, byte for byte. */
export function indexText(index: StateIndex): string {
  if (index.kind === 'array') return `[${index.items.join(',')}]`
  if (index.kind === 'whole') return index.text
  // `parts` holds the keys in `keys` order: both are filled together (indexState).
  const parts = [...index.parts].map(([k, l]) => `${JSON.stringify(k)}:${levelText(l)}`)
  return `{${parts.join(',')}}`
}

/** One list of items, old and new, as `pieces` reads it. */
interface Lists {
  oldLength: number
  nextLength: number
  /** Whether old item `j` is new item `i`, to the byte. */
  same: (j: number, i: number) => boolean
  /** An old item equal to new item `i`, anywhere in the old list, or undefined. */
  find: (i: number) => number | undefined
  /** The new item `i` as written into a `{"v"}` piece. */
  item: (i: number) => Json
  /**
   * The old items a changed new item `i` may be patched against, likeliest first, given the old
   * index expected next and the old items no new item copies (`free`, worked out when first asked).
   */
  candidates: (i: number, expect: number, free: () => readonly number[]) => readonly number[]
  /** The JSON text of an item's value (an entry's value without its key) and the new item's value. */
  oldValue: (j: number) => string
  nextValue: (i: number) => { text: string; value: Json }
}

/** An old item's index for a nested patch: null when it is too short or not an object or array. */
function nestedIndex(oldText: string): StateIndex | null {
  if (oldText.length < NESTED_MIN) return null
  const open = oldText.charCodeAt(0)
  return open === 0x7b || open === 0x5b ? indexState(JSON.parse(oldText)) : null
}

/** A changed item patched against an old one, or null when writing it again is shorter. */
function nestedPatch(old: StateIndex, next: { text: string; value: Json }, nextIndex: StateIndex): { patch: ModulePatch; length: number } | null {
  const { patch } = diffState(old, next.value, nextIndex)
  if (patch === null || '=' in patch) return null
  const length = JSON.stringify(patch).length
  return length < next.text.length ? { patch, length } : null
}

/** How many old items a changed item is tried against; the shortest patch wins. */
const MAX_CANDIDATES = 8

/** The candidate a long changed item patches shortest against, or null: it is written again. */
function bestNested(next: { text: string; value: Json }, candidates: readonly number[], oldIndexAt: (j: number) => StateIndex | null): { j: number; patch: ModulePatch } | null {
  if (next.text.length < NESTED_MIN) return null
  const nextIndex = indexState(next.value)
  let best: { j: number; patch: ModulePatch; length: number } | null = null
  for (const j of candidates.slice(0, MAX_CANDIDATES)) {
    const oldIndex = oldIndexAt(j)
    const tried = oldIndex === null ? null : nestedPatch(oldIndex, next, nextIndex)
    if (tried !== null && (best === null || tried.length < best.length)) best = { j, ...tried }
  }
  return best
}

/**
 * Each new item's equal old item (-1: none), the old index expected when it was looked at, and
 * whether every item stood where it was. An item equal to the old one expected next (or the one
 * after it: one old item gone) continues the run; any other equal old item is found by `find`. Each
 * item is compared once, here.
 */
function matches(l: Lists): { from: Int32Array; expectAt: Int32Array; inPlace: boolean } {
  const from = new Int32Array(l.nextLength)
  const expectAt = new Int32Array(l.nextLength)
  let expect = 0
  let inPlace = l.nextLength === l.oldLength
  for (let i = 0; i < l.nextLength; i++) {
    expectAt[i] = expect
    let f: number | undefined
    if (expect < l.oldLength && l.same(expect, i)) f = expect
    else if (expect + 1 < l.oldLength && l.same(expect + 1, i)) f = expect + 1
    // Past the old list's end an item is new (the loot list growing): no lookup of every old item.
    else if (expect < l.oldLength) f = l.find(i)
    from[i] = f ?? -1
    if (f !== i) inPlace = false
    if (f !== undefined) expect = f + 1
  }
  return { from, expectAt, inPlace }
}

/**
 * The new list as pieces of the old one: runs of old items that still stand, in order, and the new
 * or changed items between them (any copy of equal text rebuilds the same JSON). A changed item is
 * patched against the candidate that gives the shortest patch, or written whole when that is
 * shorter. Null when the lists are the same.
 */
function pieces(l: Lists): Piece[] | null {
  const { from, expectAt, inPlace } = matches(l)
  if (inPlace) return null
  let freeOld: number[] | null = null
  const free = (): readonly number[] => {
    if (freeOld === null) {
      const used = new Uint8Array(l.oldLength)
      for (const f of from) if (f >= 0) used[f] = 1
      freeOld = []
      for (let j = 0; j < l.oldLength; j++) if (used[j] === 0) freeOld.push(j)
    }
    return freeOld
  }
  // Each old item tried is parsed and indexed once, however many new items try it.
  const oldIndexes = new Map<number, StateIndex | null>()
  const oldIndexAt = (j: number): StateIndex | null => {
    if (!oldIndexes.has(j)) oldIndexes.set(j, nestedIndex(l.oldValue(j)))
    return oldIndexes.get(j) ?? null
  }
  const out: Piece[] = []
  let run: [number, number] | null = null
  for (let i = 0; i < l.nextLength; i++) {
    const f = from[i]
    if (f >= 0) {
      if (run !== null && run[0] + run[1] === f) run[1]++
      else {
        run = [f, 1]
        out.push(run)
      }
      continue
    }
    run = null
    const best = bestNested(l.nextValue(i), l.candidates(i, expectAt[i], free), oldIndexAt)
    out.push(best === null ? { v: l.item(i) } : { d: [best.j, best.patch] })
  }
  return out
}

function arrayPieces(old: readonly string[], next: readonly string[], arr: readonly unknown[]): Piece[] | null {
  let at: Map<string, number> | null = null
  return pieces({
    oldLength: old.length,
    nextLength: next.length,
    same: (j, i) => old[j] === next[i],
    find: (i) => {
      if (at === null) {
        at = new Map()
        for (let j = old.length - 1; j >= 0; j--) at.set(old[j], j)
      }
      return at.get(next[i])
    },
    item: (i) => arr[i],
    // The old item in this one's place first, then the old items no new item copies, nearest first.
    candidates: (_i, expect, free) => {
      const out = expect < old.length ? [expect] : []
      const others = free().filter((j) => j !== expect && old[j].length >= NESTED_MIN)
      others.sort((a, b) => Math.abs(a - expect) - Math.abs(b - expect))
      return out.concat(others)
    },
    oldValue: (j) => old[j],
    nextValue: (i) => ({ text: next[i], value: arr[i] })
  })
}

interface Entries {
  keys: readonly string[]
  vals: readonly string[]
}

function entryPieces(old: Entries, next: Entries, obj: Record<string, unknown>): Piece[] | null {
  // Keys are unique in an object: an entry is found by its key, and equal when its value is too.
  let keyAt: Map<string, number> | null = null
  const oldAt = (k: string): number | undefined => {
    keyAt ??= new Map(old.keys.map((key, j) => [key, j]))
    return keyAt.get(k)
  }
  const same = (j: number, i: number): boolean => old.keys[j] === next.keys[i] && old.vals[j] === next.vals[i]
  return pieces({
    oldLength: old.keys.length,
    nextLength: next.keys.length,
    same,
    find: (i) => {
      const j = oldAt(next.keys[i])
      return j !== undefined && same(j, i) ? j : undefined
    },
    item: (i) => [next.keys[i], obj[next.keys[i]]],
    // An entry's value is patched only against the old value under the same key.
    candidates: (i, expect) => {
      if (old.keys[expect] === next.keys[i]) return [expect]
      const j = oldAt(next.keys[i])
      return j === undefined ? [] : [j]
    },
    oldValue: (j) => old.vals[j],
    nextValue: (i) => ({ text: next.vals[i], value: obj[next.keys[i]] })
  })
}

const sameItems = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((t, i) => t === b[i])

/** One level's patch from `old` to `next`, or null when its text did not move. */
function partPatch(old: Level | undefined, next: Level, nextValue: unknown): Part | null {
  if (old?.kind === next.kind) {
    if (next.kind === 'array' && old.kind === 'array') {
      const a = arrayPieces(old.items, next.items, nextValue as unknown[])
      return a === null ? null : { a }
    }
    if (next.kind === 'object' && old.kind === 'object') {
      const e = entryPieces(old, next, nextValue as Record<string, unknown>)
      return e === null ? null : { e }
    }
    if (next.kind === 'whole' && old.kind === 'whole' && old.text === next.text) return null
  }
  return { '=': nextValue }
}

/**
 * What changed from the state `old` indexes to `next`: the patch, or null when its JSON text is the
 * same, and `next`'s index for the save after (`index`, when the caller has it already).
 */
export function diffState(old: StateIndex | null, next: unknown, index: StateIndex = indexState(next)): { patch: ModulePatch | null; index: StateIndex } {
  if (old?.kind !== index.kind) return { patch: { '=': next }, index }
  if (index.kind === 'whole' && old.kind === 'whole') return { patch: old.text === index.text ? null : { '=': next }, index }
  if (index.kind === 'array' && old.kind === 'array') {
    const a = arrayPieces(old.items, index.items, next as unknown[])
    return { patch: a === null ? null : { a }, index }
  }
  if (index.kind !== 'object' || old.kind !== 'object') return { patch: { '=': next }, index }
  return { patch: objectPatch(old, index, next as Record<string, unknown>), index }
}

/** A top-level object's patch: each key's value patched apart, and the key list when it moved. */
function objectPatch(old: Extract<StateIndex, { kind: 'object' }>, index: Extract<StateIndex, { kind: 'object' }>, obj: Record<string, unknown>): ModulePatch | null {
  const o: Record<string, Part> = {}
  let changed = false
  for (const [k, level] of index.parts) {
    const p = partPatch(old.parts.get(k), level, obj[k])
    if (p !== null) {
      o[k] = p
      changed = true
    }
  }
  const keysMoved = !sameItems(old.keys, index.keys)
  if (!changed && !keysMoved) return null
  return keysMoved ? { o, k: index.keys } : { o }
}

// ---------------------------------------------------------------------------------------- apply

/** A patch that does not fit the state it is applied to: the journal line is refused. */
class Misfit extends Error {}

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)

function rebuild(old: readonly unknown[], ps: unknown, nested: (oldItem: unknown, patch: unknown) => unknown): unknown[] {
  if (!Array.isArray(ps)) throw new Misfit('pieces')
  const out: unknown[] = []
  const at = (j: unknown): number => {
    if (!Number.isInteger(j) || (j as number) < 0 || (j as number) >= old.length) throw new Misfit('index out of range')
    return j as number
  }
  for (const p of ps as unknown[]) {
    if (Array.isArray(p)) {
      const [from, n] = p as unknown[]
      if (p.length !== 2 || !Number.isInteger(n) || (n as number) < 1) throw new Misfit('run')
      const f = at(from)
      at(f + (n as number) - 1)
      for (let i = f; i < f + (n as number); i++) out.push(old[i])
    } else if (isPlainObject(p) && own(p, 'v')) {
      out.push(p.v)
    } else if (isPlainObject(p) && Array.isArray(p.d) && p.d.length === 2) {
      out.push(nested(old[at(p.d[0])], p.d[1]))
    } else {
      throw new Misfit('piece')
    }
  }
  return out
}

function applyEntryPatch(entry: unknown, patch: unknown): unknown {
  const [k, v] = entry as [string, unknown]
  return [k, applyPatch(v, patch)]
}

/** The entries an object was rebuilt from, so the next record of a replay does not take them out of
 *  it again (`kills.mobs`, a thousand entries, rebuilt once per record). Objects are never changed
 *  after they are built here. */
const builtFrom = new WeakMap<object, unknown[]>()

function applyPart(old: unknown, part: unknown): unknown {
  if (!isPlainObject(part)) throw new Misfit('part')
  if (own(part, '=')) return part['=']
  if (part.a !== undefined) {
    if (!Array.isArray(old)) throw new Misfit('not an array')
    return rebuild(old, part.a, applyPatch)
  }
  if (part.e !== undefined) {
    if (!isPlainObject(old)) throw new Misfit('not an object')
    const entries = rebuild(builtFrom.get(old) ?? Object.entries(old), part.e, applyEntryPatch)
    const out: Record<string, unknown> = {}
    for (const e of entries) {
      if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || own(out, e[0])) throw new Misfit('entry')
      out[e[0]] = e[1]
    }
    builtFrom.set(out, entries)
    return out
  }
  throw new Misfit('part kind')
}

/**
 * `old` with `patch` applied, as a new value (`old` is not changed: a record that fails halfway
 * leaves every state as it was). Throws when the patch does not fit `old`.
 */
export function applyPatch(old: unknown, patch: unknown): unknown {
  return isPlainObject(patch) && patch.o !== undefined ? applyObjectPatch(old, patch) : applyPart(old, patch)
}

/** An `{"o"}` patch: the named keys patched, the rest kept, in the key list's order. */
function applyObjectPatch(old: unknown, patch: Record<string, unknown>): Record<string, unknown> {
  if (!isPlainObject(old) || !isPlainObject(patch.o)) throw new Misfit('not an object')
  const o = patch.o
  const keys = patch.k === undefined ? Object.keys(old) : patch.k
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === 'string')) throw new Misfit('keys')
  const out: Record<string, unknown> = {}
  for (const k of keys) {
    if (own(out, k)) throw new Misfit('key twice')
    if (own(o, k)) out[k] = applyPart(old[k], o[k])
    else if (own(old, k)) out[k] = old[k]
    else throw new Misfit('key not held')
  }
  for (const k of Object.keys(o)) if (!own(out, k)) throw new Misfit('patched key not kept')
  return out
}
