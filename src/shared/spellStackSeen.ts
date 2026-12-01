// spellStackSeen.ts - BUFF PAIRS THAT SHARE A STAT AND STILL STAND TOGETHER, MEASURED (fork #13).
//
// Without the player's own `spells_us.txt` the buff solver can only call two buffs conflicting
// because they state the same stat (`grantsShareASlot`, the "flagged" tier of `spellLoadout.ts`).
// That is usually right (the owner's log: Talisman of the Beast blocked by Strength, Dexterous Aura
// by Dexterity, Feet like Cat by Agility, Inner Fire by Skin like Steel) and wrong for the pairs
// below. The owner (2026-11-30) keeps Fury / Rage beside Strength, Dexterity and Agility, and Inner
// Fire beside Shifting Shield, in his WAR/SHM/MNK buff sets; the suggestion dropped one side.
//
// THE EVIDENCE (read 2026-11-30):
//   * The game's own stacking, through the client spell file (`spellStack.ts`, the exact tier):
//     every Frenzy / Berserker rung (Burst of Strength, Frenzy, Fury, Rage, Voice of the Berserker)
//     "stacks" with every rung of the Strength, Dexterity and Agility lines and of both AC lines
//     (the Shaman AC line and Inner Fire -> Protect); Inner Fire "stacks" with Guardian, Shifting
//     Shield and Shroud of the Spirits. The same engine says Inner Fire x Skin like Steel and
//     Protect x Shifting Shield overwrite, so neither is listed here.
//   * Drywrought's log (WAR/SHM/MNK, oggok): a frenzy landing ("You go berserk." / "You lose
//     yourself in your rage and go berserk.") with a strength, dexterity or agility buff already up,
//     or the other way round, 30 / 25 / 29 times (Shifting Shield 3, Inner Fire 11), and the other
//     buff never faded at that moment; Shifting Shield and Inner Fire landed together at 15:42:20
//     and 17:08:52 on 2026-11-28 and both stayed up. No "did not take hold" names any of these pairs,
//     while it does name Strength blocked by Harnessing of Spirit and Inner Fire by Skin like Steel,
//     the two the exact engine also calls overwrites.
//
// Only the flagged tier reads `stacksAsSeen`: with the client file the exact engine already says the
// same. `conflictsAsSeen` (below) is read in both tiers. The player's own logs add pairs of the same
// kind at run time (`buffConflictsSeen.ts`, read beside `conflictsAsSeen` in `spellLoadout.ts`).
// Pure. Tests: tests/spellStackSeen.test.mts.

/** The fields a pair is matched on: a buff's name and its shipped ladder's line. */
export interface StackSeenSpell {
  name: string
  line?: string
}

const FRENZY = 'Frenzy / Berserker line'
const STAT_LINES = /^(Strength|Dexterity|Agility) line/
const SHAMAN_AC = 'Shaman AC line (Scale Skin line)'
const INNER_FIRE_AC = 'AC / skin buff line (Inner Fire -> Protect)'

function oneWay(a: StackSeenSpell, b: StackSeenSpell): boolean {
  if ((a.line ?? '').startsWith(FRENZY) && (STAT_LINES.test(b.line ?? '') || b.line === SHAMAN_AC || b.line === INNER_FIRE_AC)) return true
  return a.name === 'Inner Fire' && b.line === SHAMAN_AC
}

/** True when the pair is measured to stand together though both state the same stat. */
export function stacksAsSeen(a: StackSeenSpell, b: StackSeenSpell): boolean {
  return oneWay(a, b) || oneWay(b, a)
}

// ── AND A PAIR THE GAME'S FILE CALLS STACKING THAT THE GAME REFUSES (owner, 2026-11-30) ─────────
//
// The owner: "harnessing of spirit doesn't stack with Str, Dex, Sta, that's why i don't use it",
// then cast the whole set over Harnessing of Spirit IV to measure it (log, 2026-11-30 19:45-19:46):
//
//   BLOCKED by Harnessing of Spirit:  Infusion of Spirit, Talisman of Altuna, Dexterity, Strength
//   LANDED beside it:                 Stamina ("You feel robust."), Agility, Guardian, Spirit of
//                                     Bih`Li, Resist Cold / Fire / Poison / Magic (Rage was up first)
//
// The client file's exact engine says exactly this for Harnessing (it blocks Strength, Dexterity and
// Talisman of Altuna, and stacks with Stamina). INFUSION OF SPIRIT, the newer rung of the same line,
// is NOT Harnessing: the owner's log of 2026-11-22 20:18:48-20:19:16 has Infusion land ("You are
// infused with power."), then Talisman of Altuna, Stamina, Dexterity, Agility and Strength each land
// over it with no fade, and the client file also says Infusion stacks with all of them. So this rule
// names Harnessing of Spirit only, and applies in the flagged tier's place too (a machine with no
// spell file). It is matched by NAME, never by line.

const HARNESSING = 'Harnessing of Spirit'
const HARNESSING_BLOCKS = /^(Strength line|Dexterity line|Talisman line)/

function blocksOneWay(a: StackSeenSpell, b: StackSeenSpell): boolean {
  return a.name === HARNESSING && HARNESSING_BLOCKS.test(b.line ?? '')
}

/** True when the pair is measured NOT to stand together, whatever the client file says. */
export function conflictsAsSeen(a: StackSeenSpell, b: StackSeenSpell): boolean {
  return blocksOneWay(a, b) || blocksOneWay(b, a)
}
