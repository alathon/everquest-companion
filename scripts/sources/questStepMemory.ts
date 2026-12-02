/**
 * What a checklist has named so far, so a later line's short form can be read: "Turn in Juice,
 * Goo, and Bunker Cell #1" after the part introduced [[Bog Juice]], [[Edible Goo]] and
 * [[Bunker Cell #1]]; "to Merko" after [[Merko Quetalis]]. PURE.
 *
 * The rule is the brief's: a short form resolves only where it is unambiguous; otherwise the item
 * is left out of the step rather than guessed.
 *  - a name written in full matches itself;
 *  - else every word of the short form must be in the item's name, and exactly one item not yet
 *    handed over may qualify: in the same part first, then on the whole page;
 *  - a plural ("both Tokens", "the three Souls", "the books") takes several items only when they
 *    share that noun as their head word, and their number is the one stated (or, unstated, at
 *    least two in the same part).
 */
import type { QuestItemNeed } from '../../src/shared/quests/types'
import { numberOf } from './questLine'

interface KnownItem {
  name: string
  words: Set<string>
  head: string
  part: string | undefined
  count?: number
  /** the part whose line stated `count` */
  countPart: string | undefined
  given: boolean
}

const STOP = new Set([
  'a', 'an', 'the', 'of', 'your', 'his', 'her', 'their', 'my', 'this', 'that', 'these', 'those', 'some', 'to', 'in', 'and', 'alone', 'together', 'clicked', 'new', 'full'
])
const ALL_WORDS = new Set(['both', 'all'])
/** Words that name nothing by themselves ("the items", "the rest"). */
const GENERIC = new Set(['item', 'it', 'them', 'thing', 'everything', 'piece', 'part', 'one', 'rest', 'other', 'following', 'component', 'reward', 'stuff', 'quest'])

/** A page title's disambiguation suffix is no part of the name: `Tektite (Item)`. */
const SUFFIX_RE = /\s*\([^)]*\)\s*$/

/** `Tokens` -> `token`, `Berries` -> `berry`; a word ending in `ss` or `us` keeps its `s`. */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y'
  if (word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1)
  return word
}

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['`’]s\b/g, '')
    .replace(/['`’]/g, '')
    .split(/[^a-z0-9#]+/)
    .filter(Boolean)
}

/** A name's content words, singular. */
function contentWords(text: string): string[] {
  return wordsOf(text)
    .filter((w) => !STOP.has(w))
    .map(singular)
}

/** The noun a name hangs on: the last word before its first "of", else its last word. */
function headWord(name: string): string {
  const words = wordsOf(name)
  const of = words.indexOf('of')
  const upTo = of > 0 ? words.slice(0, of) : words
  return singular(upTo[upTo.length - 1] ?? '')
}

interface Phrase {
  words: string[]
  /** a stated number ("three", "both" = 2), or undefined */
  count?: number
  /** "all", or a plural noun */
  plural: boolean
}

function readPhrase(text: string): Phrase {
  const raw = wordsOf(text).filter((w) => !STOP.has(w))
  let count: number | undefined
  let all = false
  const words: string[] = []
  for (const w of raw) {
    const n = numberOf(w)
    if (w === 'both') count = 2
    else if (n !== undefined) count = n
    else if (ALL_WORDS.has(w)) all = true
    else words.push(w)
  }
  const last = words[words.length - 1] ?? ''
  return { words: words.map(singular), count, plural: all || count !== undefined || singular(last) !== last }
}

/** The section a part key is in: questSteps.ts writes `block|heading` and, under a top line, `block|heading|line`. */
const sectionOf = (part: string | undefined): string => (part ?? '').split('|').slice(0, 2).join('|')

export class StepMemory {
  private readonly items: KnownItem[] = []
  private readonly npcs: string[] = []
  private readonly named: { name: string; words: Set<string> }[] = []

  /** An item the page names somewhere (the quest's required items and rewards): a line may write it in full with no link. */
  noteNamed(name: string): void {
    const bare = name.replace(SUFFIX_RE, '') || name
    if (!this.named.some((n) => n.name.toLowerCase() === name.toLowerCase())) this.named.push({ name, words: new Set(contentWords(bare)) })
  }

  /** The page's item a stretch of plain words spells out: every word of its name and no other. */
  namedItem(text: string): string | undefined {
    const words = readPhrase(text).words
    if (words.length === 0 || words.every((w) => GENERIC.has(w))) return undefined
    const hits = this.named.filter((n) => sameWords(n.words, words))
    return hits.length === 1 ? hits[0].name : undefined
  }

  /** "the items", "all three items": everything the section named and has not handed over, when that is several. */
  private restOf(part: string | undefined, count: number | undefined): QuestItemNeed[] {
    // Only inside a checklist's section: a walkthrough has none, and "the items" there is anything above.
    const open = part?.includes('|') ? this.items.filter((i) => !i.given && sectionOf(i.part) === sectionOf(part)) : []
    if (open.length < 2 || (count !== undefined && count !== open.length)) return []
    return open.map((i) => need(i))
  }

  /**
   * An item a line links: known from here on. The first mention keeps its part. Its count is the
   * one stated where it was last introduced: "Acquire a [[Sapphire]]" for the vambraces ends the
   * "2x [[Sapphire]]" the bracers asked for.
   */
  noteItem(name: string, part: string | undefined, count?: number): void {
    const key = name.toLowerCase()
    const known = this.items.find((i) => i.name.toLowerCase() === key)
    if (known) {
      known.given = false
      if (part !== known.countPart) known.count = count
      known.countPart = part
      return
    }
    const bare = name.replace(SUFFIX_RE, '') || name
    this.items.push({ name, words: new Set(contentWords(bare)), head: headWord(bare), part, count, countPart: part, given: false })
  }

  noteNpc(name: string): void {
    if (!this.npcs.some((n) => n.toLowerCase() === name.toLowerCase())) this.npcs.push(name)
  }

  /** The item was handed over: a later short form no longer means it. */
  markGiven(name: string): void {
    const known = this.items.find((i) => i.name.toLowerCase() === name.toLowerCase())
    if (known) known.given = true
  }

  /** The items a short form names, or [] when it names none clearly. */
  resolveItems(text: string, part: string | undefined): QuestItemNeed[] {
    const phrase = readPhrase(text)
    if (phrase.words.length > 0 && phrase.words.every((w) => w === 'item')) return this.restOf(part, phrase.count)
    if (phrase.words.length === 0 || phrase.words.every((w) => GENERIC.has(w))) return []
    const exact = this.items.find((i) => sameWords(i.words, phrase.words))
    if (exact) return [need(exact, phrase.count)]
    if (phrase.plural) {
      const several = this.pluralMatch(phrase, part)
      if (several.length > 1) return several.map((i) => need(i))
    }
    const one = this.singleMatch(phrase.words, part, phrase.plural)
    // "the two livers" after "Collect two [[Barracuda Liver]]" is two of one item. "The 6 scrolls"
    // beside a lone [[Scroll in a Bottle]] is six different things: a stated number the item's own
    // line did not state names no item here.
    if (!one) return this.spelled(text, phrase.count)
    if (phrase.count !== undefined && phrase.count > 1 && phrase.count !== one.count) return []
    return [need(one)]
  }

  private spelled(text: string, count: number | undefined): QuestItemNeed[] {
    const item = this.namedItem(text)
    if (item === undefined) return []
    return count !== undefined && count > 1 ? [{ item, count }] : [{ item }]
  }

  /** Several items the plural names: one noun is their head word, several words are all in the name. */
  private pluralMatch(phrase: Phrase, part: string | undefined): KnownItem[] {
    const one = phrase.words.length === 1
    const all = this.items.filter((i) => (one ? i.head === phrase.words[0] : phrase.words.every((w) => i.words.has(w))))
    const open = all.filter((i) => !i.given)
    const here = open.filter((i) => i.part === part)
    if (phrase.count !== undefined) {
      // The stated number picks the set: still held in this part, still held anywhere, or all of them.
      return [here, open, all].find((set) => set.length === phrase.count) ?? []
    }
    return one && here.length >= 2 ? here : []
  }

  /** The one item, not yet handed over, whose name holds every word: in the same part first, then on the page. */
  private singleMatch(words: string[], part: string | undefined, plural: boolean): KnownItem | undefined {
    const all = this.items.filter((i) => words.every((w) => i.words.has(w)))
    const tiers = [all.filter((i) => !i.given && i.part === part), all.filter((i) => !i.given)]
    const noun = words[words.length - 1]
    for (const tier of tiers) {
      if (tier.length === 1) return tier[0]
      // Several hold a plural's word: the one it is the head noun of ("the coins": Old Silver Coin, not Coin Pouch).
      const headed = plural ? tier.filter((i) => i.head === noun) : []
      if (tier.length > 1) return headed.length === 1 ? headed[0] : undefined
    }
    return undefined
  }

  /** The NPC a short name means ("Merko", "Inte Akera"): exactly one known NPC holds every word. */
  resolveNpc(text: string): string | undefined {
    const words = wordsOf(text)
    if (words.length === 0 || words.every((w) => STOP.has(w))) return undefined
    const hits = this.npcs.filter((n) => {
      const have = new Set(wordsOf(n))
      return words.every((w) => have.has(w))
    })
    return hits.length === 1 ? hits[0] : undefined
  }

  /** The known NPC whose name, or first name, opens `text`; with how much of `text` it took. */
  npcAtStart(text: string): { name: string; length: number } | undefined {
    const m = /^((?:[A-Z][\w`'-]*)(?:\s+(?:[A-Z][\w`'-]*|of|the))*)/.exec(text)
    if (!m) return undefined
    const lead = m[1].split(/\s+/)
    for (let n = lead.length; n > 0; n--) {
      const cand = lead.slice(0, n).join(' ')
      const name = cand.length >= 4 ? this.resolveNpc(cand) : undefined
      if (name) return { name, length: cand.length }
    }
    return undefined
  }
}

function sameWords(have: Set<string>, words: string[]): boolean {
  return have.size === new Set(words).size && words.every((w) => have.has(w))
}

function need(item: KnownItem, stated?: number): QuestItemNeed {
  const count = stated !== undefined && stated > 1 ? stated : item.count
  return count !== undefined && count > 1 ? { item: item.name, count } : { item: item.name }
}
