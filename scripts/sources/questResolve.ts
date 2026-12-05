/**
 * A name as a quest page (or a review override) spells it, found in our data. PURE.
 *
 * The readers write a name the way the page does: `bandage` for the item `Bandages`, `Mistmoore`
 * for the zone `Castle Mistmoore` (a wiki redirect). The pack keeps an item's or NPC's spelling where
 * the step shows it (D14) and resolves what it knows about the name (item sources, the NPC's zone
 * and position, the page to link) through the one record this finds; a step zone becomes the zone
 * table's name. Faction names: src/shared/quests/questFactionNames.ts. Tried in order, the first
 * step that finds anything decides:
 *
 *   exact      the name as written
 *   case       case folded, `_` read as a space: MediaWiki's own title folding, so it comes before
 *              a redirect (`Hall_of_the_Ebon_Mask` is that page, not the page it redirects to)
 *   redirect   a redirect in the committed redirect cache lands on a name of the table
 *   fragment   a link's `#fragment` cut (`Bunker Cell #1` is page `Bunker Cell`)
 *   article    a leading a / an / the added or taken off, hyphens read as spaces
 *   number     the last word singular or plural (`bandage` / `Bandages`, `Muffins` / `Muffin`):
 *              items and NPCs only, the names that count things (`Qeynos Citizens` is no plural)
 *   spacing    spaces and punctuation ignored (`ButcherBlock`): zones only, as zoneKey folds them.
 *              A faction name is matched by src/shared/quests/questFactionNames.ts, not here
 *   spelling   the page writer's slips (`spellingKey`): a possessive `'s` dropped or added, other
 *              quotes and punctuation ignored (`Koada`Vie` / `Koada'Vie`), a / an / the anywhere
 *              (`Ytyrs the Reborn`), EVERY word singular (`Small Pieces of Ore`, `Scout Cape` /
 *              `Scouts Cape`), `3rd` read as `third`, spaces ignored (`Will O Wisp` / `Willowisp`);
 *              zones also in any word order (`Qeynos North`). Items, NPCs and zones. A name found
 *              here is a MISSPELLING: the app shows the record (questPack.ts `withFixedNames`: an
 *              NPC or zone by its name; an item by its info's `page`, its name keys the graph node)
 *
 * A step that finds two different records is AMBIGUOUS and stops: nothing is guessed, the name
 * stays unresolved. "Different" is the caller's `id`: two spellings of one record are one record.
 */
import { titleKey } from './questPage'

export type ResolveStep = 'exact' | 'case' | 'redirect' | 'fragment' | 'article' | 'number' | 'spacing' | 'spelling'

export type Resolution<T> =
  | { value: T; step: ResolveStep; ambiguous?: undefined }
  | { ambiguous: T[]; step: ResolveStep; value?: undefined }
  | undefined

const ARTICLE_RE = /^(?:an?|the) /

/** Case folded, a leading article off, hyphens read as spaces. */
export function articleKey(name: string): string {
  return titleKey(name).replace(/-/g, ' ').replace(/\s+/g, ' ').replace(ARTICLE_RE, '').trim()
}

/** One word's singular by the plain English endings; a word it cannot read stays as it is. */
export function singularWord(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`
  if (/(?:ss|us|is)$/.test(word)) return word
  if (/(?:ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith("s")) return word.slice(0, -1)
  return word
}

/** `articleKey` with its last word singular: the key a singular and its plural share. */
export function numberKey(name: string): string {
  const key = articleKey(name)
  const at = key.lastIndexOf(' ')
  return at < 0 ? singularWord(key) : `${key.slice(0, at + 1)}${singularWord(key.slice(at + 1))}`
}

/** Letters and digits only, a leading article off: what the spacing step compares, and one faction's identity. */
export function spacingKey(name: string): string {
  return articleKey(name).replace(/[^a-z0-9]/g, '')
}

/** The same with the article kept: `TheDead` runs its article in, so it meets `The Dead` only this way. */
const runKey = (name: string): string => titleKey(name).replace(/[^a-z0-9]/g, '')

const ORDINALS: Readonly<Record<string, string>> = { '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth', '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth', '10th': 'tenth' }
const ARTICLES = new Set(['a', 'an', 'the'])

/**
 * A name's words as the spelling step reads them: lower case, every quote read as `'`, a word's
 * possessive `'s` off and its other quotes dropped, every other mark a space, `3rd` as `third`, a / an /
 * the dropped wherever they stand, each word singular (`singularWord`).
 */
export function spellingWords(name: string): string[] {
  return titleKey(name)
    .replace(/[`’‘]/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .split(' ')
    .map((w) => w.replace(/'s$/, '').replace(/'/g, ''))
    .map((w) => ORDINALS[w] ?? w)
    .filter((w) => w !== '' && !ARTICLES.has(w))
    .map(singularWord)
}

/** The spelling step's key: `spellingWords` run together, so spacing does not count (`Will O Wisp` / `Willowisp`). */
export function spellingKey(name: string): string {
  return spellingWords(name).join('')
}

/** The same words in any order (zones: `Qeynos North` is `North Qeynos`). */
export function wordOrderKey(name: string): string {
  return [...spellingWords(name)].sort().join(' ')
}

/** Optimal string alignment distance: inserts, deletes, substitutions and two neighbours swapped, one edit each. */
export function editDistance(a: string, b: string): number {
  let prev2: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1)
      row.push(d)
    }
    prev2 = prev
    prev = row
  }
  return prev[b.length]
}

/** The edits one word may take: none for a word of 4 letters or fewer or one holding a digit, 1 up to 7 letters, 2 beyond. */
export function wordSlack(a: string, b: string): number {
  const len = Math.max(a.length, b.length)
  if (len <= 4 || /\d/.test(a) || /\d/.test(b)) return 0
  return len <= 7 ? 1 : 2
}

/** A word's letters in order (the words hold a to z and digits only). */
const sortedLetters = (w: string): string => w.split('').sort().join('')

/** One word of a name against the record's: the same, or a slip that keeps its first letter: within
 *  `wordSlack` edits, or (5 letters or more) the same letters with one or more moved (`Fironia` / `Firiona`). */
function wordClose(a: string, b: string): boolean {
  if (a === b) return true
  if (!b.startsWith(a.charAt(0)) || wordSlack(a, b) === 0) return false
  return editDistance(a, b) <= wordSlack(a, b) || (a.length === b.length && sortedLetters(a) === sortedLetters(b))
}

/**
 * THE closeness rule for a reader's misspelling claim (READER.md `spellings`): the page's spelling and
 * our record's name are close when the spelling step would meet them (`spellingKey`), when they hold the
 * same words in another order, or word by word, the same number of words (`spellingWords`) with each
 * pair `wordClose` (`Seamus` / `Shamus`, `Tascar` / `Tacar`, `Fironia` / `Firiona`). `Camin` / `Tain` and
 * `Mardon` / `Caradon` (another first letter), `Ryla` / `Rykas` (four letters take no slip), `Galub` /
 * `Glurg` and `Pg. 74` / `Pg. 76` are not close.
 */
export function spellingClose(page: string, record: string): boolean {
  return wordsClose(spellingWords(page), spellingWords(record))
}

function wordsClose(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false
  if (a.join('') === b.join('') || [...a].sort().join(' ') === [...b].sort().join(' ')) return true
  return a.length === b.length && a.every((w, i) => wordClose(w, b[i]))
}

export interface NameIndexOptions {
  /** the page a redirect lands on, or the name itself (QuestNames.redirect) */
  redirect?: (name: string) => string
  /** try the spacing step (zones) */
  spacing?: boolean
  /** try the number step (items and NPCs; default on) */
  number?: boolean
  /** let the spelling step meet a name's words in any order (zones) */
  wordOrder?: boolean
}

type Bucket<T> = Map<string, T>

/** A table of names, each standing for one record (`id` says which records are the same one). */
export class NameIndex<T> {
  private readonly exact = new Map<string, Bucket<T>>()
  private readonly folded = new Map<string, Bucket<T>>()
  private readonly article = new Map<string, Bucket<T>>()
  private readonly number = new Map<string, Bucket<T>>()
  private readonly spacing = new Map<string, Bucket<T>>()
  private readonly spelling = new Map<string, Bucket<T>>()
  private readonly order = new Map<string, Bucket<T>>()
  /** every name added, with its words: what `near` scans */
  private readonly named: { name: string; words: string[]; value: T }[] = []

  constructor(
    private readonly id: (value: T) => string,
    private readonly opts: NameIndexOptions = {}
  ) {}

  private put(map: Map<string, Bucket<T>>, key: string, value: T): void {
    if (key === '') return
    const bucket = map.get(key) ?? new Map<string, T>()
    const id = this.id(value)
    if (!bucket.has(id)) bucket.set(id, value)
    map.set(key, bucket)
  }

  /** `name` stands for `value`. */
  add(name: string, value: T): void {
    this.put(this.exact, name.trim(), value)
    this.put(this.folded, titleKey(name), value)
    this.put(this.article, articleKey(name), value)
    this.put(this.number, numberKey(name), value)
    if (this.opts.spacing) {
      this.put(this.spacing, spacingKey(name), value)
      this.put(this.spacing, runKey(name), value)
    }
    this.put(this.spelling, spellingKey(name), value)
    if (this.opts.wordOrder) this.put(this.order, wordOrderKey(name), value)
    if (name.trim() !== '') this.named.push({ name: name.trim(), words: spellingWords(name), value })
  }

  private hits(map: Map<string, Bucket<T>>, key: string): T[] {
    return [...(map.get(key)?.values() ?? [])]
  }

  /** The probes of each step, in order. */
  private probes(name: string): [ResolveStep, () => T[]][] {
    const to = this.opts.redirect?.(name) ?? name
    const hash = name.indexOf('#')
    const out: [ResolveStep, () => T[]][] = [
      ['exact', () => this.hits(this.exact, name.trim())],
      ['case', () => this.hits(this.folded, titleKey(name))],
      ['redirect', () => (to === name ? [] : this.union(this.hits(this.exact, to.trim()), this.hits(this.folded, titleKey(to))))],
      ['fragment', () => (hash > 0 ? this.hits(this.folded, titleKey(name.slice(0, hash))) : [])],
      ['article', () => this.union(this.hits(this.article, articleKey(name)), to === name ? [] : this.hits(this.article, articleKey(to)))],
      ['number', () => (this.opts.number === false ? [] : this.hits(this.number, numberKey(name)))]
    ]
    if (this.opts.spacing) out.push(['spacing', () => this.union(this.hits(this.spacing, spacingKey(name)), this.hits(this.spacing, runKey(name)))])
    out.push(['spelling', () => this.union(this.hits(this.spelling, spellingKey(name)), this.opts.wordOrder ? this.hits(this.order, wordOrderKey(name)) : [])])
    return out
  }

  private union(a: readonly T[], b: readonly T[]): T[] {
    const seen = new Map<string, T>()
    for (const v of [...a, ...b]) if (!seen.has(this.id(v))) seen.set(this.id(v), v)
    return [...seen.values()]
  }

  /** The one record `name` stands for, the step that found it, or the records a step could not choose between. */
  resolve(name: string): Resolution<T> {
    if (name.trim() === '') return undefined
    for (const [step, probe] of this.probes(name)) {
      const found = this.union(probe(), [])
      if (found.length === 1) return { value: found[0], step }
      if (found.length > 1) return { ambiguous: found, step }
    }
    return undefined
  }

  /**
   * The records a name our data does not resolve may be a misspelling of: each name added that is
   * `spellingClose` to it, one entry a record (its first such name), at most `max`. Candidates only, for
   * a reader to confirm (READER.md `near`): nothing here resolves a name.
   */
  near(name: string, max = 5): { name: string; value: T }[] {
    const words = spellingWords(name)
    if (words.join('').length < 4) return []
    const out = new Map<string, { name: string; value: T }>()
    for (const n of this.named) {
      if (out.size >= max) break
      if (out.has(this.id(n.value))) continue
      if (n.words.length !== words.length && n.words.join('') !== words.join('')) continue
      if (wordsClose(words, n.words)) out.set(this.id(n.value), { name: n.name, value: n.value })
    }
    return [...out.values()]
  }
}

// ---- the zone table --------------------------------------------------------------

/** The zone table (src/shared/zones.ts) as a table of names: name, aliases and the mob catalog's spellings, each the zone's own name. */
export function zoneNameIndex(zones: readonly { name: string; aliases?: readonly string[]; mobCatalogNames?: readonly string[] }[], redirect?: (name: string) => string): NameIndex<string> {
  const ix = new NameIndex<string>((z) => z, { redirect, spacing: true, number: false, wordOrder: true })
  for (const z of zones) for (const n of [z.name, ...(z.aliases ?? []), ...(z.mobCatalogNames ?? [])]) ix.add(n, z.name)
  return ix
}
