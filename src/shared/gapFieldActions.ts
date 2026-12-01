// shared/gapFieldActions.ts — the chips of the rows that are one field of a mob page: a picture
// (gapImages.ts), a respawn (gapRespawns.ts) and a known NPC's missing quests, its related_quests
// (gapQuestGivers.ts); an AA's row on the AA page (gapAas.ts); a spell page's figures (gapSpellFigures.ts). Out of gaps.ts, which sits at the factoring ceiling (eslint max-lines).

import type { GapAction, GapDomain, GapRow } from './gaps'
import { respawnAction } from './gapRespawns'
import { questGiverAction } from './gapQuestGivers'
import { wikiEditUrl, wikiPageUrl, wikiUploadUrl } from './gapUrls'
import { iconWhy } from './gapIcons'
import { recipeWhy } from './gapRecipe'
import { AA_PAGE, aaFixWhy } from './gapAas'
import { spellFigureWhy } from './gapSpellFigures'
import { locUpdateWhy } from './gapLocUpdates'
import { levelAlsoWhy, levelUpdateWhy, lookForText, lookHintWhy } from './gapLevelUpdates'
import { dropsFromWhy } from './gapDropsFromUpdates'

/** An image row's chip: upload the file; the page's imagefilename line added, or fixed when it names another file. */
function imageAction(row: GapRow, file = row.image ?? ''): GapAction {
  const fix = row.pageImage === undefined ? 'add an imagefilename line if the page has none' : `the page's imagefilename says ${row.pageImage}: change it to ${file}`
  return { kind: 'addToWiki', label: 'Upload image', why: `Upload a screenshot as ${file}; ${fix}.`, href: wikiUploadUrl(file) }
}

const FIELD_ACTION: Partial<Record<GapDomain, (row: GapRow) => GapAction>> = {
  image: (row) => imageAction(row),
  respawn: (row) => respawnAction(row),
  aa: (row) => ({ kind: 'checkWiki', label: row.aaFix?.placeholder === true ? 'Check AA page' : 'Fix AA page', why: row.aaFix === undefined ? '' : aaFixWhy(row.aaFix), href: wikiEditUrl(AA_PAGE) }),
  // The spell's page itself, to read before fixing; the row's editor button opens its editor.
  figure: (row) => ({ kind: 'checkWiki', label: 'Spell page', why: row.figureFix === undefined ? '' : spellFigureWhy(row.figureFix), href: wikiPageUrl(row.page ?? row.name) })
}

/** The row's one chip when it is one field of a mob page; undefined otherwise. */
export function fieldAction(row: GapRow): GapAction | undefined {
  if (row.questGaps !== undefined) return questGiverAction(row)
  // An item page that states no icon id: the one field of an ITEM page this file words (gapIcons.ts).
  if (row.iconUpdate !== undefined) return { kind: 'addToWiki', label: 'Add icon to item page', why: iconWhy(row.name), href: wikiEditUrl(row.iconUpdate.page) }
  if (row.recipeUpdate !== undefined) return { kind: 'addToWiki', label: 'Add recipe to item page', why: recipeWhy(row.name), href: wikiEditUrl(row.recipeUpdate.page) }
  // An NPC page with no spawn point, and the log's /loc beside it (gapLocUpdates.ts).
  if (row.locUpdate !== undefined && row.levelUpdate !== undefined) {
    return { kind: 'addToWiki', label: 'Add location and level to page', why: `${locUpdateWhy(row.locUpdate)} ${levelAlsoWhy(row.levelUpdate)}`, href: wikiEditUrl(row.locUpdate.page) }
  }
  if (row.locUpdate !== undefined) return { kind: 'addToWiki', label: 'Add location to page', why: locUpdateWhy(row.locUpdate) + lookForText(row), href: wikiEditUrl(row.locUpdate.page) }
  // An NPC page with no level, and the player's /con of it (gapLevelUpdates.ts).
  if (row.levelUpdate !== undefined) return { kind: 'addToWiki', label: 'Add level to page', why: levelUpdateWhy(row.levelUpdate, row), href: wikiEditUrl(row.levelUpdate.page) }
  // Nothing to paste yet: what to gather in game (gapLevelUpdates.ts).
  if (row.lookHint !== undefined) return { kind: 'checkWiki', label: 'Needs a look', why: lookHintWhy(row.lookHint, row.name) }
  // An item page that names no mob under dropsfrom, and the player's loot of it (gapDropsFromUpdates.ts).
  if (row.dropsFromUpdate !== undefined) return { kind: 'addToWiki', label: 'Add dropped-by to page', why: dropsFromWhy(row), href: wikiEditUrl(row.dropsFromUpdate.page) }
  return FIELD_ACTION[row.domain]?.(row)
}
