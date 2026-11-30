// storeWikiDrops.ts: the persisted "Show the wiki's drop numbers" switch (requirements/drop-db-submit.md,
// 2026-11-29), through the `settingsStore` door because store.ts sits at its 400-line ceiling.
// Additive and optional, so no schema bump: an absent key means OFF, the shipped default. A new
// network read is the player's choice (RULES.md rule 15; the drop-database write is off by default too).

import { settingsStore } from './store'

/** True only when the player turned the wiki's drop numbers on. */
export function getWikiDropsOn(): boolean {
  return settingsStore.get('wikiDropsOn') === true
}

export function setWikiDropsOn(on: boolean): boolean {
  settingsStore.set('wikiDropsOn', on)
  return getWikiDropsOn()
}
