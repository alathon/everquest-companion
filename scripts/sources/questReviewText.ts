/**
 * The page as text the quest review's checks can search (questReviewValidate.ts): names found
 * case- and markup-insensitively, with the wiki's leading article and link pipes; counts found in
 * the sentence or list line that names the item, or in the lead-in line of that list
 * (plan D14, amended after the trial of 2026-12-02). PURE.
 */

/** Lower case, quotes dropped, every other mark a space; padded so a word search needs no regex. */
export function normText(s: string): string {
  const t = s
    .toLowerCase()
    .replace(/&#0?39;|&apos;|&#96;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[`'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return ` ${t} `
}

/** `[[Target|Label]]` read as both, brackets dropped so `[[Gland]]s` reads `Glands`. */
export function expandLinks(wikitext: string): string {
  return wikitext.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$1 | $2').replace(/\[\[|\]\]/g, '')
}

export function pageHaystack(wikitext: string, extra: readonly string[] = []): string {
  return normText([expandLinks(wikitext), ...extra].join('\n'))
}

/** A name's search key: normalized, without the wiki's leading article. */
export function nameCore(name: string): string {
  return normText(name).trim().replace(/^(?:a|an|the) /, '')
}

/** Where the name occurs (start offsets) in a normalized text, allowing a plural `s` / `es`. */
function occurrences(hay: string, name: string): number[] {
  const core = nameCore(name)
  if (core === '') return []
  const out: number[] = []
  for (let i = hay.indexOf(` ${core}`); i >= 0; i = hay.indexOf(` ${core}`, i + 1)) {
    const rest = hay.slice(i + 1 + core.length)
    if (rest.startsWith(' ') || rest.startsWith('s ') || rest.startsWith('es ')) out.push(i)
  }
  return out
}

export const onPage = (hay: string, name: string): boolean => occurrences(hay, name).length > 0

// ---- counts -----------------------------------------------------------------------------------

export interface PageLine {
  text: string
  /** list depth: the number of leading `*` / `#`, 0 for prose */
  depth: number
}

const KEEP = String.fromCharCode(0xe000)

/** The page's lines with links read, plus extra lines (the witness's) as prose. */
export function pageLines(wikitext: string, extra: readonly string[] = []): PageLine[] {
  const safe = wikitext.replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/([.!?])\s/g, `$1${KEEP}`))
  const lines = [...expandLinks(safe).split('\n'), ...extra]
  return lines.map((text) => ({ text, depth: /^\s*([*#]+)/.exec(text)?.[1].length ?? 0 }))
}

/** A `pageLines` line cut into sentences (a link's own `. ` kept whole). */
export const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?])\s+/).map((s) => s.split(KEEP).join(' '))

/** The line a list line sits under: its parent item, or the prose line that leads into the list. */
function leadIn(lines: readonly PageLine[], at: number): string | undefined {
  const depth = lines[at].depth
  if (depth === 0) return undefined
  for (let j = at - 1; j >= 0; j--) {
    if (lines[j].text.trim() === '') continue
    if (lines[j].depth < depth) return lines[j].text
  }
  return undefined
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']

/** Is `count` written in this text: digits (`4`, `4x`), a word (`four`, `all four`), `a pair` / `both`, `a dozen`? */
export function statesNumber(text: string, count: number): boolean {
  const norm = normText(text)
  if (new RegExp(`(?<![0-9])${String(count)}(?![0-9])`).test(norm)) return true
  const word = NUMBER_WORDS[count] as string | undefined
  if (word !== undefined && norm.includes(` ${word} `)) return true
  if (count === 2 && / (?:pair|both) /.test(norm)) return true
  return count === 12 && norm.includes(' dozen ')
}

/** Does the page state `count` with `item`: in the sentence that names it, its list line, or that list's lead-in? */
export function countStated(lines: readonly PageLine[], item: string, count: number): boolean {
  return lines.some((line, i) => {
    if (!onPage(normText(line.text), item)) return false
    const contexts = sentencesOf(line.text).filter((s) => onPage(normText(s), item))
    if (line.depth > 0) contexts.push(line.text, leadIn(lines, i) ?? '')
    return contexts.some((c) => statesNumber(c, count))
  })
}
