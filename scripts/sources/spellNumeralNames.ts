/**
 * The one derivation of `src/shared/spellNumeralNames.json`, shared by its writer
 * (`scripts/gen-spell-numeral-names.mts`) and its pin test (`tests/spellNumeralNames.test.mts`).
 */

import { RANK_NUMERAL_ALTERNATION } from '../../src/shared/spellKey'

const ENDS_IN_NUMERAL = new RegExp(` (?:${RANK_NUMERAL_ALTERNATION})$`)
/** `Cannibalization I, when activated, ...`: the spell an activated AA casts, as its text names it. */
const AA_CAST = new RegExp(`([A-Z][A-Za-z'\`]*(?: [A-Za-z'\`]+)* (?:${RANK_NUMERAL_ALTERNATION})), when activated`, 'g')

/** Folded the way the spell key folds a name: trimmed, apostrophe marks dropped, lowercase. */
export function foldSpellName(name: string): string {
  return name.trim().replace(/[`'’]/g, '').toLowerCase()
}

/** Sorted, deduped, folded: catalog names ending in a numeral, and the spells activated AAs name. */
export function spellNumeralNamesFrom(catalogNames: readonly string[], aaTexts: readonly string[]): string[] {
  const out = new Set<string>()
  for (const name of catalogNames) if (ENDS_IN_NUMERAL.test(name.trim())) out.add(foldSpellName(name))
  for (const text of aaTexts) for (const m of text.matchAll(AA_CAST)) out.add(foldSpellName(m[1]))
  return [...out].sort()
}
