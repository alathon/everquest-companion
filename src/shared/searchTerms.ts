// searchTerms.ts — a search for several words at once (fork PR #24, owner 2026-12-05;
// requirements/loot-search.md). Each word is a plain part of a name, any case, and a name matches
// when ANY of the words is in it or, under "all", when every one is. The box that types the words
// is components/ChipTermSearch.tsx; the Loot tab and the Overview "Loot search" widget match
// through here. Pure.
//
// NO SYNTAX. A word is never a pattern: "mote OR fragment" typed as one word looks for that very
// text, and `[fire].*` for those characters. The words and the Any / All choice are the whole
// language.
//
// LOWERCASED ONCE (lib/search.ts, the app's search pattern). `matchWords` lowercases the words when
// it is built, and the test it returns takes a name that is ALREADY lowercase: a caller holding a
// lowercased key per row (lootGrouping's `itemKey`) pays nothing per row for the case, and one that
// does not lowercases the name itself, only while a search is on. No words means no test at all
// (null), so a caller skips its filtering pass, exactly as the single search box always did.

export type MatchMode = 'any' | 'all'

/** What a search box holds. */
export interface TermSearch {
  /** The words made chips (Enter or a comma), in the order they were added. */
  terms: readonly string[]
  /** The text still in the box. It searches too, so a single word needs no Enter. */
  text: string
  /** How two or more words combine. */
  mode: MatchMode
}

export const NO_TERMS: readonly string[] = []
export const EMPTY_TERM_SEARCH: TermSearch = { terms: NO_TERMS, text: '', mode: 'any' }

/** How many chips one search holds, in the box and in a stored search. */
export const MAX_SEARCH_TERMS = 8

/** Every word a search looks for: the chips, then the text still in the box; trimmed, blanks dropped. */
export function searchWords(s: { terms?: readonly string[]; text: string }): string[] {
  const words: string[] = []
  for (const w of [...(s.terms ?? NO_TERMS), s.text]) {
    const t = w.trim()
    if (t !== '') words.push(t)
  }
  return words
}

/** A test of one ALREADY-LOWERCASED name. */
export type NameMatch = (lowerName: string) => boolean

/** The test for these words, built once per search; null when there are no words. */
export function matchWords(words: readonly string[], mode: MatchMode): NameMatch | null {
  if (words.length === 0) return null
  const lower = words.map((w) => w.toLowerCase())
  return mode === 'all' ? (name) => lower.every((w) => name.includes(w)) : (name) => lower.some((w) => name.includes(w))
}

/** The chips after adding `typed`: each trimmed; a blank, or a word that is already a chip in any
 *  case, is skipped; never more than MAX_SEARCH_TERMS. */
export function addTerms(terms: readonly string[], typed: readonly string[]): string[] {
  const out = [...terms]
  const seen = new Set(out.map((t) => t.toLowerCase()))
  for (const w of typed) {
    const t = w.trim()
    const k = t.toLowerCase()
    if (t === '' || seen.has(k) || out.length >= MAX_SEARCH_TERMS) continue
    seen.add(k)
    out.push(t)
  }
  return out
}

/** Stored chips from any value: its strings, each cut to `maxLength`, through `addTerms`. Never throws. */
export function readTerms(raw: unknown, maxLength: number): string[] {
  if (!Array.isArray(raw)) return []
  return addTerms(NO_TERMS, raw.filter((v): v is string => typeof v === 'string').map((v) => v.slice(0, maxLength)))
}

/** A stored match mode: 'all' only when it says so. */
export function readMatchMode(raw: unknown): MatchMode {
  return raw === 'all' ? 'all' : 'any'
}
