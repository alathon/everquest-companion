// shared/spellRenames.ts — SPELLS THE GAME RENAMED, so a name from either side of a patch finds the same spell.
//
// The 2026-12-15 patch renamed the Kunark teleport spells "to match the other teleportation spells (for example,
// Wind of the North is now Circle of Skyfire Mountains, and Tishan's Relocation is now Skyfire Mountains Portal)"
// (official patch notes, plans/2026-12-15-patch-check.md). The wiki and the app's corpus keep the old name until the
// wiki moves the page (then the old name arrives as a redirect, `otherNames`), while a spellbook export written
// after the patch has the new one. Without this table the book and the corpus never meet: the Spellbook tab's
// "I don't have" filter lists a ported druid's Wind of the North as missing, and the World map's route drops the
// port.
//
// THE RULE: a pair goes in only on the game's own word (patch notes naming both names, or the client's
// `spells_us.txt` giving one spell id both names in two snapshots: `client-files-diff.mts`). Never a guess from the
// naming pattern. Each pair works both ways, so it stays right after the wiki catches up. Pure.

import { spellCanonKey } from './spellKey'

export interface SpellRename {
  /** the name before the patch (the wiki's, and the corpus's until the page moves) */
  from: string
  /** the name the game uses since the patch */
  to: string
  /** the patch day */
  patch: string
  /** the game's own word for it */
  source: string
}

const NOTES_1215 = 'official patch notes 2026-12-15, Spells: "for example, Wind of the North is now Circle of Skyfire Mountains, and Tishan\'s Relocation is now Skyfire Mountains Portal"'

/** Every rename the game has stated. The other Kunark teleports wait for the patched client's spells_us.txt. */
export const SPELL_RENAMES: readonly SpellRename[] = [
  { from: 'Wind of the North', to: 'Circle of Skyfire Mountains', patch: '2026-12-15', source: NOTES_1215 },
  { from: "Tishan's Relocation", to: 'Skyfire Mountains Portal', patch: '2026-12-15', source: NOTES_1215 }
]

const PARTNER: ReadonlyMap<string, string> = new Map(
  SPELL_RENAMES.flatMap((r) => [
    [spellCanonKey(r.from), r.to],
    [spellCanonKey(r.to), r.from]
  ])
)

/** A spell name and, when the game renamed it, its name on the other side of the rename. */
export function spellNameVariants(name: string): string[] {
  const other = PARTNER.get(spellCanonKey(name))
  return other === undefined ? [name] : [name, other]
}
