// shared/scrollSpell.ts — the spell a scroll's item name teaches. The game and the wiki name a spell
// scroll `Spell: <spell>` (a song `Song: <song>`); where such a name is printed as an item, the app shows
// the spell's own card (owner, 2026-12-05). The wiki's merchant pages link a scroll to its spell page the
// same way (gapItemsSold.ts `soldLink`).

const SCROLL = /^\s*(?:Spell|Song):\s*(.+?)\s*$/i

/** `Spell: Gather Shadows` -> `Gather Shadows`; `Song: Selo's Accelerando` -> `Selo's Accelerando`; any other name -> undefined. */
export function scrollSpellName(item: string): string | undefined {
  const m = SCROLL.exec(item)
  return m === null || m[1] === '' ? undefined : m[1]
}
