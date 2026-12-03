// itemDisplayName.ts — HOW AN ITEM NAME READS ON SCREEN, where that differs from the item's name.
//
// Today that is one family: the Plane of Sky wind runes. The game names the item `Wind Rune Geza`
// (the loot line says "You looted a Wind Rune Geza from ... and stored it in your currency", the
// wiki page is `Wind Rune Geza`, posky.json and the item DB key on it), but the game's own
// Currencies tab lists the same rune as "Geza Wind Runes". The owner (2026-12-02) wants the app to
// read the way that tab does: "<Name> Wind Rune" for one, "<Name> Wind Runes" for any other count.
//
// DISPLAY ONLY. A name is a join key everywhere else (log matching, held counts, the item DB, wiki
// links, favorites, hand counts), so this is applied at the point a name is DRAWN and nowhere
// before it. Callers keep passing the real name to every lookup, link and store; only the text a
// player reads goes through here. The committed scrapes are not edited, because their generators
// rewrite them wholesale (the itemRenames.ts reasoning).
//
// Every other name comes back unchanged, so a caller can run any item name through it.

/** `Wind Rune Geza` (any case) → `Geza`; anything else, including a bare `Wind Rune`, → null. */
const WIND_RUNE = /^\s*wind rune\s+([a-z]+)\s*$/i
/** The bare `Wind Rune` older turn-in lines name, with no rune word after it. */
const BARE_WIND_RUNE = /^\s*wind rune\s*$/i

/** Is this the real item name of a Plane of Sky wind rune (`Wind Rune Geza`, any case)? */
export function isWindRuneName(name: string): boolean {
  return WIND_RUNE.test(name)
}

/**
 * The name to DRAW for an item, read the way the game's Currencies tab reads it.
 *
 * `Wind Rune Geza` → `Geza Wind Rune`, or `Geza Wind Runes` when `count` is given and is not 1.
 * Leave `count` out where the screen shows a bare name with no count beside it (a table cell whose
 * count is its own column, a hover card's title): that reads as one rune. Any name that is not a
 * wind rune comes back exactly as given, whatever the count.
 */
export function itemDisplayName(name: string, count?: number): string {
  const plural = count !== undefined && count !== 1
  const m = WIND_RUNE.exec(name)
  if (m !== null) {
    const word = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()
    return `${word} Wind Rune${plural ? 's' : ''}`
  }
  if (BARE_WIND_RUNE.test(name)) return plural ? 'Wind Runes' : 'Wind Rune'
  return name
}
