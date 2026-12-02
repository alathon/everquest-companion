// shared/quests/questPackCells.ts — what the quest pack's shipped form is made of (questPackCodec.ts). PURE.
//
// A packed file is plain JSON: name tables (every name once) and records as tuples with fixed
// positions. Three rules hold for every tuple:
//
//   * A name is its table id, counted from 1. `0` is "no name here".
//   * An absent field is `0` where a present value can never be 0 (an id, a list, a string, an
//     enum counted from 1), and `null` where it can (a plain number). Absent fields at a tuple's
//     end are cut off.
//   * A field the codec does not know rides along by name in the tuple's last slot (`extras`), so a
//     field added to the contract is never lost in the build: it is only stored less tightly until
//     the codec learns it.

import type { QuestItemNeed, QuestLoc } from './types'

export type Cell = number | string | null | Cell[] | Record<string, unknown>

/** A name table being filled: ids from 1, in first-use order after any names seeded first. */
export class NameTable {
  readonly names: string[] = []
  private readonly ids = new Map<string, number>()

  constructor(seed: readonly string[] = []) {
    for (const name of seed) this.id(name)
  }

  /** The id of a name, added when new; 0 for no name. */
  id(name: string | undefined): number {
    if (name === undefined) return 0
    const known = this.ids.get(name)
    if (known !== undefined) return known
    this.names.push(name)
    this.ids.set(name, this.names.length)
    return this.names.length
  }

  /** A list of names as ids; 0 for no list. */
  idsOf(names: readonly string[] | undefined): Cell {
    return names === undefined ? 0 : names.map((n) => this.id(n))
  }
}

export const num = (c: Cell | undefined): number | undefined => (typeof c === 'number' ? c : undefined)
export const str = (c: Cell | undefined): string | undefined => (typeof c === 'string' ? c : undefined)
export const list = (c: Cell | undefined): Cell[] | undefined => (Array.isArray(c) ? c : undefined)

/** The name an id stands for; undefined for 0 and for anything that is no id. */
export function nameOf(table: readonly string[], c: Cell | undefined): string | undefined {
  return typeof c === 'number' && c > 0 ? table[c - 1] : undefined
}

export function namesOf(table: readonly string[], c: Cell | undefined): string[] | undefined {
  return list(c)?.map((id) => nameOf(table, id) ?? '')
}

/** A tuple without the absent fields at its end. */
export function trimmed(tuple: Cell[]): Cell[] {
  let end = tuple.length
  while (end > 0 && (tuple[end - 1] === 0 || tuple[end - 1] === null)) end--
  return tuple.slice(0, end)
}

/** An object from its fields, the absent ones left out. */
export function record<T>(fields: [keyof T & string, unknown][]): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of fields) if (value !== undefined) out[key] = value
  return out as T
}

/** The fields of a record the codec has no slot for, or 0 when it has one for each. */
export function extrasOf(rec: object, known: ReadonlySet<string>): Cell {
  const extra = Object.entries(rec).filter(([key, value]) => !known.has(key) && value !== undefined)
  return extra.length === 0 ? 0 : Object.fromEntries(extra)
}

export function extrasIn(c: Cell | undefined): Record<string, unknown> {
  return typeof c === 'object' && c !== null && !Array.isArray(c) ? c : {}
}

// ---- the small shapes several records share ---------------------------------------------------

export const packLoc = (loc: QuestLoc | undefined): Cell => (loc === undefined ? 0 : loc.z === undefined ? [loc.y, loc.x] : [loc.y, loc.x, loc.z])

export function unpackLoc(c: Cell | undefined): QuestLoc | undefined {
  const at = list(c)
  if (!at) return undefined
  const [y, x, z] = at.map((n) => num(n) ?? 0)
  return at.length > 2 ? { y, x, z } : { y, x }
}

/** `{ item }` is the item's id; `{ item, count }` is `[id, count]`. */
export function packNeeds(needs: readonly QuestItemNeed[] | undefined, items: NameTable): Cell {
  if (needs === undefined) return 0
  return needs.map((n) => (n.count === undefined ? items.id(n.item) : [items.id(n.item), n.count]))
}

export function unpackNeeds(c: Cell | undefined, items: readonly string[]): QuestItemNeed[] | undefined {
  return list(c)?.map((n) => {
    const pair = list(n)
    return pair ? { item: nameOf(items, pair[0]) ?? '', count: num(pair[1]) ?? 1 } : { item: nameOf(items, n) ?? '' }
  })
}

/** A closed list of words as ids from 1, in the list's order. A word outside the list is kept as itself. */
export function enumOf<T extends string>(words: readonly T[]): { id: (word: T | undefined) => Cell; word: (c: Cell | undefined) => T | undefined } {
  return {
    id: (word) => (word === undefined ? 0 : words.includes(word) ? words.indexOf(word) + 1 : word),
    word: (c) => (typeof c === 'string' ? (c as T) : typeof c === 'number' && c > 0 ? words[c - 1] : undefined)
  }
}
