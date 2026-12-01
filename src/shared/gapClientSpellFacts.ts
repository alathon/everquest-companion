// shared/gapClientSpellFacts.ts — what the install's spell files state about a spell, for a copied
// spell page (src/main/gapSpellFacts.ts). Out of gaps.ts, which sits at its size ceiling (eslint
// max-lines); gaps.ts re-exports it.

/** One spell as the client files state it; absent fields were not stated (or are zero). */
/** What the install's spells_us.txt / spells_us_str.txt state about a spell (src/main/gapSpellFacts.ts). */
export interface ClientSpellFacts {
  /** `[[Shaman]] - Level 43` order: the classes that can scribe it, with their level. */
  classes: { cls: string; level: number }[]
  mana?: number
  range?: number
  /** Seconds, as the wiki writes them (`1.50`). */
  castTime?: string
  recastTime?: string
  /** `Magic (-10)`. */
  resist?: string
  msgOnYou?: string
  msgOnOther?: string
  msgWearsOff?: string
  /** `|spellicon`: spells_us.txt field 75 unshifted, 76 raw in a patched file (the wiki's number on 741 of 749 cached pages that write one). */
  icon?: number
  /** dbstr_us.txt's description, placeholders (`#1`, `%z`) as the file has them; the window fills them. */
  description?: string
}
