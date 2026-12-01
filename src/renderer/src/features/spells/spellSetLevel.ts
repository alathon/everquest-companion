// spells/spellSetLevel.ts - THE LEVEL THE SPELL SETS TAB, FILL AND THE OVERLAY SUGGEST FOR (fork #13).
//
// One rule for all three (useSpellSetSuggestInputs.ts): the level typed on the tab, else the log's,
// else the cap; never above today's cap and never below 1. The tab's level box already refuses a
// number above the cap, so a typed level above it can only be one typed before the cap went down
// (Preferences > Expansions set back an era): it reads as the cap, as the overlay always read it,
// rather than as a level no character can be. Pure: tests/spellSetLevel.test.mts.

/** The level to suggest for: `typed` (null follows the log), else `logLevel`, else `cap`; within 1..cap. */
export function spellSetLevel(typed: number | null, logLevel: number | undefined, cap: number): number {
  return Math.max(1, Math.min(typed ?? logLevel ?? cap, cap))
}
