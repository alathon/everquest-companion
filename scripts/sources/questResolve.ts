/**
 * A name as a quest page (or a review override) spells it, found in our data. PURE.
 *
 * The readers write a name the way the page does: `bandage` for the item `Bandages`, `Mistmoore`
 * for the zone `Castle Mistmoore` (a wiki redirect), `TempleofSolusekRo` for the faction `Temple of
 * Solusek Ro`. The pack keeps that spelling where the step shows it (D14) and resolves what it
 * knows about the name (item sources, the NPC's zone and position, the page to link) through the
 * one record this finds. Tried in order, the first step that finds anything decides:
 *
 *   exact      the name as written
 *   case       case folded, `_` read as a space: MediaWiki's own title folding, so it comes before
 *              a redirect (`Hall_of_the_Ebon_Mask` is the faction, not the page it redirects to)
 *   redirect   a redirect in the committed redirect cache lands on a name of the table
 *   fragment   a link's `#fragment` cut (`Bunker Cell #1` is page `Bunker Cell`)
 *   article    a leading a / an / the added or taken off, hyphens read as spaces
 *   number     the last word singular or plural (`bandage` / `Bandages`, `Muffins` / `Muffin`):
 *              items and NPCs only, the names that count things (`Qeynos Citizens` is no plural)
 *   spacing    spaces and punctuation ignored (`TempleofSolusekRo`): factions and zones only, the
 *              tables the app itself folds this way (factionNameKey, zoneKey)
 *
 * A step that finds two different records is AMBIGUOUS and stops: nothing is guessed, the name
 * stays unresolved. "Different" is the caller's `id`: two spellings of one record are one record.
 */
import { titleKey } from './questPage'

export type ResolveStep = 'exact' | 'case' | 'redirect' | 'fragment' | 'article' | 'number' | 'spacing'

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

export interface NameIndexOptions {
  /** the page a redirect lands on, or the name itself (QuestNames.redirect) */
  redirect?: (name: string) => string
  /** try the spacing step (factions and zones) */
  spacing?: boolean
  /** try the number step (items and NPCs; default on) */
  number?: boolean
}

type Bucket<T> = Map<string, T>

/** A table of names, each standing for one record (`id` says which records are the same one). */
export class NameIndex<T> {
  private readonly exact = new Map<string, Bucket<T>>()
  private readonly folded = new Map<string, Bucket<T>>()
  private readonly article = new Map<string, Bucket<T>>()
  private readonly number = new Map<string, Bucket<T>>()
  private readonly spacing = new Map<string, Bucket<T>>()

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
}

// ---- the zone and faction tables --------------------------------------------------------------

/** The zone table (src/shared/zones.ts) as a table of names: name, aliases and the mob catalog's spellings, each the zone's own name. */
export function zoneNameIndex(zones: readonly { name: string; aliases?: readonly string[]; mobCatalogNames?: readonly string[] }[], redirect?: (name: string) => string): NameIndex<string> {
  const ix = new NameIndex<string>((z) => z, { redirect, spacing: true, number: false })
  for (const z of zones) for (const n of [z.name, ...(z.aliases ?? []), ...(z.mobCatalogNames ?? [])]) ix.add(n, z.name)
  return ix
}

/**
 * The factions the mob pages name, as a table of names. One faction is every spelling of one
 * `spacingKey` (`Circle of Unseen Hands`, `Circle Of Unseen Hands`, `CircleofUnseenHands`); its own
 * name is the spelling with spaces the most mob pages use, the one the game's faction list writes.
 */
export function factionNameIndex(mobs: readonly { factions?: readonly string[] }[], redirect?: (name: string) => string): NameIndex<string> {
  const counts = new Map<string, Map<string, number>>()
  for (const m of mobs) {
    for (const f of m.factions ?? []) {
      const key = spacingKey(f)
      if (key === '') continue
      const c = counts.get(key) ?? new Map<string, number>()
      c.set(f, (c.get(f) ?? 0) + 1)
      counts.set(key, c)
    }
  }
  const ix = new NameIndex<string>((f) => spacingKey(f), { redirect, spacing: true, number: false })
  for (const c of counts.values()) {
    const spelled = [...c].sort((a, b) => Number(b[0].includes(' ')) - Number(a[0].includes(' ')) || b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    for (const n of c.keys()) ix.add(n, spelled[0][0])
  }
  return ix
}
