/** Plain item-name clauses. The legacy query remains the first clause. */
export type LootSearchMode = 'any' | 'all'

export interface LootSearchClauses {
  clauses?: readonly string[]
  mode?: LootSearchMode
}

export const EMPTY_LOOT_CLAUSES: readonly string[] = []

export function lootSearchTerms(query: string, clauses: readonly string[] = EMPTY_LOOT_CLAUSES): string[] {
  return [query, ...clauses].map((s) => s.trim()).filter((s) => s !== '')
}

/** Compile once per search, then compare literal substrings without interpreting syntax. */
export function lootItemMatcher(query: string, { clauses, mode = 'any' }: LootSearchClauses = {}): (item: string) => boolean {
  const terms = lootSearchTerms(query, clauses).map((s) => s.toLowerCase())
  return (item) => {
    const name = item.toLowerCase()
    return terms.length === 0 || (mode === 'all' ? terms.every((term) => name.includes(term)) : terms.some((term) => name.includes(term)))
  }
}

export function hasLootSearch(query: string, clauses?: readonly string[]): boolean {
  return lootSearchTerms(query, clauses).length > 0
}
