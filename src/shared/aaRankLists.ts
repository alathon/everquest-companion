// aaRankLists.ts — an AA Description's per-rank lists (`2/5/10%`) carried to a higher rank count, `?`
// for each rank no source prices. One copy for both places a top rank outgrows its text: the wiki's own
// rank label (scripts/sources/generalAas.ts `rankText`, the 2026-12-14 page's `Ranks 1–4` on an 8-rank
// row) and a top the game raised before the wiki (aaOfficial.ts). Pure.

/** A per-rank list of the Description (`2/5/10%`). */
const RANK_LIST = /\d+(?:\.\d+)?%?(?:\s*\/\s*\d+(?:\.\d+)?%?)+/g

/** The Description's effect lists (before its `Requirements:`) of `from` values, carried to `ranks` ranks with `?`. */
export function padRankLists(text: string, from: number, ranks: number): string {
  if (ranks <= from) return text
  const at = text.search(/Requirements:|\bRequires\b/)
  const body = at < 0 ? text : text.slice(0, at)
  const more = '/?'.repeat(ranks - from)
  const padded = body.replace(RANK_LIST, (list) => {
    if (list.split('/').length !== from) return list
    return list.endsWith('%') && list.indexOf('%') === list.length - 1 ? `${list.slice(0, -1)}${more}%` : `${list}${more}`
  })
  return at < 0 ? padded : padded + text.slice(at)
}

/** The Description's `Requirements: Level <list>`: one level for every rank, or one a rank (`12/30/50`, `51/?/?`). */
const LEVELS = /(Requirements:\s*Level\s+)((?:\d+|\?)(?:\s*\/\s*(?:\d+|\?))*)/i

/** The Description with one rank's level set in its level list, `?` for any rank between; null when it
 *  states that level already or states no level list. Used by a correction's `levelAt` (aaOfficial.ts) and
 *  by the wiki's own `Rank 4 Granted at level 55` label (scripts/sources/generalAas.ts `rankText`). */
export function withRankLevel(text: string, ranks: number, rank: number, level: number): string | null {
  const m = LEVELS.exec(text)
  if (m === null) return null
  const listed = m[2].split('/').map((v) => v.trim())
  const levels = listed.length === 1 ? Array.from({ length: ranks }, () => listed[0]) : listed
  if (levels[rank - 1] === String(level)) return null
  while (levels.length < rank) levels.push('?')
  levels[rank - 1] = String(level)
  return text.replace(LEVELS, `$1${levels.join('/')}`)
}
