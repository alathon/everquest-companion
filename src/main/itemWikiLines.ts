// itemWikiLines.ts — the line and link readers the item page parsers share (itemLookupParse.ts,
// itemCraftParse.ts): a leaf, so the craft parser can live in its own file without an import cycle.

/** The namespaces eqlwiki's own `eraFilter` skips before it asks about a link target. */
export const EXCLUDED_NS = /^(File|Image|Category|Template|Special|Help|MediaWiki|User|Talk|Media|Portal)\s*:/i

/** First `[[Page]]` / `[[Page|Label]]` in a line, split into page + display label. */
export function firstLink(s: string): { page: string; label: string } | null {
  // A Category:/File:/Special: link is page furniture, never a recipe or tradeskill.
  const m = [...s.matchAll(/\[\[([^\]]+?)\]\]/g)].find((x) => !EXCLUDED_NS.test(x[1].trim()))
  if (!m) return null
  const inner = m[1].trim()
  const pipe = inner.indexOf('|')
  const page = (pipe >= 0 ? inner.slice(0, pipe) : inner).trim()
  const label = (pipe >= 0 ? inner.slice(pipe + 1) : inner).trim()
  return label ? { page, label } : null
}

/** `(Trivial: 56)` — stated on the recipe line in `|recipes`, on the tradeskill line in
 *  `|playercrafted`. Absent on plenty of pages, so it stays optional everywhere. */
export const TRIVIAL_RE = /\(\s*Trivial:\s*(\d+)\s*\)/i

/** Split a field into trimmed, non-empty lines (the bullet lists are line-oriented). */
export function bulletLines(block: string): string[] {
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}
