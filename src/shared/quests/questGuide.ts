// quests/questGuide.ts — the Quests tab's "Wiki guide" (owner, 2026-12-05: "please add in a button or tab or
// section a user can see the wiki guide"; Malkil: the text may be shown "as long as it's attributed"). A
// quest page's own text, from the committed quest cache (zero wiki requests), shown only when the player
// picks it: the steps stay the default (plan D24, amended that day).
//
// HOW IT SHIPS: scripts/vite/questGuidePlugin.ts reads the cache at build time and ships each page's text
// through `wikiTextSource` (the first pass: what only the wiki can draw is already gone) in
// QUEST_GUIDE_BUCKETS lazily loaded chunks, a page's chunk picked by `questGuideBucket(title)`. Nothing is
// loaded until a guide is opened, then only that page's chunk. The screen turns the text into blocks with
// `wikiTextBlocks` and the same options.

import type { WikiTextOptions } from '../wikiText/wikiTextTypes'
import { wikiTextSource } from '../wikiText/wikiTextPrepass'
import { WIKI_TEXT_CHANGED } from '../wikiText/wikiTextCredit'

/** The page's `questTopTable` header is left out: the quest page shows those facts as Start here. */
export const QUEST_GUIDE_OPTIONS: WikiTextOptions = { skipTable: /questTopTable/i }

/** The credit line's note of what changed, for a quest page. */
export const QUEST_GUIDE_CHANGED = `${WIKI_TEXT_CHANGED} The quest box at the top of the page is shown above as Start here.`

/** How many chunks the guide text ships in (about 230 KB each, 2026-12-05). */
export const QUEST_GUIDE_BUCKETS = 16

/** The chunk a quest page's text ships in: FNV-1a of the title, so the build and the app agree. */
export function questGuideBucket(title: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < title.length; i++) {
    h ^= title.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h % QUEST_GUIDE_BUCKETS
}

/** One page in a chunk: its wiki page id, the revision read, the text after the first pass. */
export type QuestGuideRow = [pageId: number, rev: number, text: string]
/** A chunk: quest page title to its row. */
export type QuestGuideBucket = Record<string, QuestGuideRow>

export interface QuestGuidePage {
  title: string
  pageId: number
  rev: number
  text: string
}

export function questGuidePage(bucket: QuestGuideBucket | undefined, title: string): QuestGuidePage | undefined {
  const row = bucket?.[title]
  return row === undefined ? undefined : { title, pageId: row[0], rev: row[1], text: row[2] }
}

/** A cached quest page, as the build reads it. */
export interface QuestGuideInput {
  title: string
  pageId: number
  rev: number
  wikitext: string
}

/** The chunks the build ships: every page with text left after the first pass, in its bucket. */
export function questGuideBuckets(pages: readonly QuestGuideInput[]): QuestGuideBucket[] {
  const out: QuestGuideBucket[] = Array.from({ length: QUEST_GUIDE_BUCKETS }, () => ({}))
  for (const p of pages) {
    const text = wikiTextSource(p.wikitext, QUEST_GUIDE_OPTIONS)
    const bucket = out[questGuideBucket(p.title)]
    if (text !== '' && bucket !== undefined) bucket[p.title] = [p.pageId, p.rev, text]
  }
  return out
}
