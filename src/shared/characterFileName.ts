// characterFileName.ts - the game's per-character file names, in one place.
//
// The game names every per-character file `<prefix><Character>_<server><suffix>` (measured on the
// owner's install): `Logs/eqlog_<C>_<s>.txt`, `UI_<C>_<s>_LO1.ini` and `<C>_<s>_LO1.ini` in the
// game folder, `userdata/LF_<C>_<s>.ini` (the /advl loot filters) and `userdata/GN_<C>_<s>.txt`.
// Windows folds case, so a name is matched case folded. Pure: the tests hold it without a disk.

export interface CharacterServer {
  name: string
  server: string
}

/** `<Character>_<server>`, as the game spells it in its file names. */
export function characterStem(c: CharacterServer): string {
  return `${c.name}_${c.server}`
}

/** A name or server safe to put in a path: letters, digits, `_` and `-`; no dot, no separator. */
const SAFE_PART = /^[a-z0-9][a-z0-9_-]{0,63}$/i

/**
 * `<prefix><Character>_<server><suffix>`, or null when the name or the server could step out of
 * the folder (a dot, a slash, a colon, empty). The caller then reads nothing.
 */
export function characterFileName(c: CharacterServer, prefix: string, suffix: string): string | null {
  if (!SAFE_PART.test(c.name) || !SAFE_PART.test(c.server)) return null
  return `${prefix}${characterStem(c)}${suffix}`
}

/**
 * The listed name equal to `wanted` case folded: `{ name }`, null when none is, or 'ambiguous' when
 * several are (a case-sensitive disk holding two spellings; never guess which character it is).
 */
export function matchFileName(names: readonly string[], wanted: string): { name: string } | null | 'ambiguous' {
  const fold = wanted.toLowerCase()
  const hits = names.filter((n) => n.toLowerCase() === fold)
  if (hits.length > 1) return 'ambiguous'
  return hits.length === 1 ? { name: hits[0] } : null
}
