// shared/collections/search.ts — ONE SEARCH OVER THE BOOK (owner, 2026-12-02: players search
// rewards, to find which collection gives one, as well as items): items, pages and chapter
// rewards, each hit naming where it lives so the tab can jump there.
//
// A chapter's reward is searched by its achievement's name (`Collections: <chapter>`, the client's
// AchievementsClient.txt pattern) and by the reward's own words once the game states one (none
// does before 2026-12-08; `rewardText` returns '' until then).

import type { CollectionCatalogue } from './catalogue'

export type CollectionHitKind = 'reward' | 'page' | 'item'

export interface CollectionHit {
  kind: CollectionHitKind
  chapterId: number
  pageId?: number
  itemId?: number
  /** what matched: the item, page or achievement name */
  label: string
  /** where it lives: `Page, Chapter` or the chapter */
  where: string
}

/** The achievement a chapter grants, as the client names it. */
export function chapterAchievementName(chapterTitle: string): string {
  return `Collections: ${chapterTitle}`
}

/** Hits for `query` (2 letters or more, any case), rewards first, then pages, then items. */
export function searchCollections(
  catalogue: CollectionCatalogue,
  query: string,
  rewardText: (chapterId: number) => string = () => '',
  limit = 60
): CollectionHit[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const chapterTitle = new Map(catalogue.chapters.map((c) => [c.id, c.title]))
  const pageOf = new Map(catalogue.pages.map((p) => [p.id, p]))
  const hits: CollectionHit[] = []
  for (const c of catalogue.chapters) {
    const name = chapterAchievementName(c.title)
    if (`${name} ${rewardText(c.id)}`.toLowerCase().includes(q)) hits.push({ kind: 'reward', chapterId: c.id, label: name, where: c.title })
  }
  for (const p of catalogue.pages) {
    if (p.title.toLowerCase().includes(q)) hits.push({ kind: 'page', chapterId: p.chapterId, pageId: p.id, label: p.title, where: chapterTitle.get(p.chapterId) ?? '' })
  }
  for (const i of catalogue.items) {
    if (!i.name.toLowerCase().includes(q)) continue
    const p = pageOf.get(i.pageId)
    if (!p) continue
    hits.push({ kind: 'item', chapterId: p.chapterId, pageId: p.id, itemId: i.itemId, label: i.name, where: `${p.title}, ${chapterTitle.get(p.chapterId) ?? ''}` })
  }
  return hits.slice(0, limit)
}
