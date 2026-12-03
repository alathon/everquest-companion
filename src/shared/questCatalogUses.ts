// questCatalogUses.ts — which quest uses name a page the quest catalog holds (audit 2026-12-03,
// new-tabs cross-links B2). An item page's own `|relatedquests` link (`source: 'wiki'`) to a catalog
// page is marked `catalog`, so the Loot drill-down and the item card open it in the Quests tab as they
// do a 'quests' use; a page the catalog lacks keeps the wiki. Pure: main hands in the catalog's pages.
//
// The mark is declared here, not on `ItemQuestUse` in types.ts (that file sits at its line ceiling): a
// marked use is still an `ItemQuestUse`, and the extra field rides the IPC copy as plain JSON.

import type { ItemQuestUse } from './types'

/** A quest use, maybe marked as a page the catalog holds. */
export type CatalogMarkedUse = ItemQuestUse & { catalog?: true }

/** Is this use a quest the Quests tab can open? A catalog use always; a wiki use only once marked. */
export function opensInQuestsTab(use: CatalogMarkedUse): boolean {
  return use.source === 'quests' || use.catalog === true
}

/** Mark the 'wiki' uses whose page the catalog holds; the rest come back as they were. */
export function markCatalogUses(uses: readonly CatalogMarkedUse[], pages: ReadonlySet<string>): CatalogMarkedUse[] {
  return uses.map((u) => (u.source !== 'wiki' || u.catalog === true || !pages.has(u.page ?? u.quest) ? u : { ...u, catalog: true }))
}
