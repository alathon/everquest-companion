// classShortCodes.ts - A TWO-LETTER CODE FOR EACH CLASS, for names that must be short.
//
// The spell set editor names a set filled from the Suggested set `SH:Buff`, `SH/EN:Heal` (owner,
// 2026-11-30: "a Standard format for the names as default they can override. Possibly 2 letters per
// class colon buff or dps or heal"), and the game's set names are short (spellSetsEdit.ts,
// SPELL_SET_NAME_MAX). The codes are the ones players commonly use; no two are alike (pinned in
// tests/classShortCodes.test.mts). The app's own class code stays the three-letter `/who` one.

import type { ClassAbbr } from './classCombo'

/** Every class's two-letter code. */
export const CLASS_SHORT_CODES: Readonly<Record<ClassAbbr, string>> = {
  BER: 'BZ',
  BRD: 'BD',
  BST: 'BL',
  CLR: 'CL',
  DRU: 'DR',
  ENC: 'EN',
  MAG: 'MG',
  MNK: 'MK',
  NEC: 'NC',
  PAL: 'PL',
  RNG: 'RN',
  ROG: 'RG',
  SHD: 'SK',
  SHM: 'SH',
  WAR: 'WR',
  WIZ: 'WZ'
}

export function classShortCode(c: ClassAbbr): string {
  return CLASS_SHORT_CODES[c]
}
