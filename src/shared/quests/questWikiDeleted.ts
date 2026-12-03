// shared/quests/questWikiDeleted.ts — a quest page the wiki tags with its {{Delete}} template (17 pages,
// 9 of them "No longer in game": the "Become PvP (...)" pages). The owner's ruling (relayed 2026-12-02):
// OK to hide them by default, "as long as there is a (show not in game) or something so they can
// toggle them on." Pure. The field is the data lane's (`QuestDetail.wikiDeleted`); these two helpers
// carry the signatures the coordinator named so the two branches merge into one copy.

import type { QuestDetail, QuestDetailIndex } from './types'

/** The page carries the wiki's {{Delete}} template. */
export function questIsWikiDeleted(detail: Pick<QuestDetail, 'wikiDeleted'> | undefined): boolean {
  return detail?.wikiDeleted !== undefined && detail.wikiDeleted !== ''
}

/** The mark's words: "No longer in game" when the page's reason says so, else "Marked for deletion on
 *  the wiki"; '' for a page that carries no such template. */
export function questWikiDeletedLabel(detail: Pick<QuestDetail, 'wikiDeleted'> | undefined): string {
  if (!questIsWikiDeleted(detail)) return ''
  return /no longer in (the )?game/i.test(detail?.wikiDeleted ?? '') ? 'No longer in game' : 'Marked for deletion on the wiki'
}

/** The pages among `pages` the wiki marks for deletion (a plan's quests, for the overlay's mark). */
export function questWikiDeletedPages(pages: readonly string[], details: QuestDetailIndex): Set<string> {
  return new Set(pages.filter((p) => questIsWikiDeleted(details[p])))
}
