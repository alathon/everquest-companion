// shared/quests/questWikiPage.ts — which eqlwiki page a Quests side panel's "View <name> on wiki" opens
// (owner, 2026-12-05, on the NPC panel: "lets add view <npc name> on wiki link also"), and the link's words.
//
// THE PAGE OUR DATA RESOLVED, NEVER A GUESS: an NPC's mob page (`QuestNpcInfo.page` where the quest spells it
// otherwise: `Darkweed snakes` is page `A Darkweed Snake`), an item's (`questItemCardName`: `Bunker Cell #1` is
// page `Bunker Cell No 1`). A name our data holds no page for (no record, or `noPage`) has no link. A zone has
// none: the renderer holds no list of the wiki's zone pages (main's dropObs/titles.ts resolves them), and many
// zone names the tab shows are no zone page title (`East Freeport`; `Cazic Thule` is the god's page).

import { questItemCardName } from './questItemCard'
import type { QuestItemInfo, QuestNpcInfo } from './types'

/** The link's words: "View on wiki", or "View <name> on wiki" when it names what it opens. */
export function viewOnWikiLabel(name?: string): string {
  const n = (name ?? '').trim()
  return n === '' ? 'View on wiki' : `View ${n} on wiki`
}

/** The NPC's wiki page: the mob page the pack resolved for the quest's spelling, else the name as written.
 *  THE ONE PLACE this is read (the step panel's ↗ links it even with no record: a page to create). */
export function questNpcPage(name: string, info: Pick<QuestNpcInfo, 'page'> | undefined): string {
  const page = info?.page?.trim()
  return page !== undefined && page !== '' ? page : name
}

/** The NPC panel's page: undefined when our data has no mob page for the name. */
export function questNpcWikiPage(name: string, info: Pick<QuestNpcInfo, 'page' | 'noPage'> | undefined): string | undefined {
  if (info === undefined || info.noPage === true) return undefined
  return questNpcPage(name, info)
}

/** The item panel's page: undefined when our data has no item page for the name. */
export function questItemWikiPage(name: string, info: Pick<QuestItemInfo, 'page' | 'noPage'> | undefined): string | undefined {
  if (info === undefined || info.noPage === true) return undefined
  return questItemCardName(name, info)
}
