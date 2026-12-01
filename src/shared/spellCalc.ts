// spellCalc.ts — HOW MUCH A CLIENT SPELL SLOT IS WORTH AT A CASTER LEVEL: the one reader of the
// client's `calc` code (fork #13, 2026-11-30).
//
// An effect slot of `spells_us.txt` is `slot | effect | base | limit | CALC | MAX`
// (`main/resist/spellsUsParse.ts` carries the measurement). `calc` names how the magnitude grows
// with the caster's level; `max`, where non-zero, caps it. This file was written three times
// before, and the three disagreed: `spellMetrics.ts` (figures), `spellStack.ts` (stacking) and
// `resistTerms.ts` (resist debuffs) each kept a table. At level 50, base 10, code 110 read 20 for a
// figure and 35 for a stacking contest; code 5 read 260 and 10. This is the one table now, and
// every code in it was settled by EVIDENCE, not by which file was older.
//
// THE INSTRUMENT. For every catalog effect line that states a level ramp (`by 12 (L44) to 14
// (L52)`, two or more points), each client slot of the same spell under the code in question was
// read at each stated level by each candidate formula: the old figures table, the old stacking
// table and EQEmu's `CalcSpellEffectValue_formula`. A candidate FITS a line when it lands on every
// stated point exactly (owner's install and `spells.json`, 2026-11-30; a slot and a line of
// different effects never fit, so the counts below are the fitting pairs, not the tried ones):
//
//   1..99  base + calc x level. Code 5 fits 17 lines (`Force Strike` 530 (L41) to 575 (L50), base
//          325; `Heroism` 360 (L52) to 400 (L60), base 100; the `Pillar of ...` nukes) and code 1
//          fits 2 (`Renew Elements`, `Sharik's Replenishing`); JOS-451 fitted 2, 3, 4, 6, 7, 10 and
//          15 the same way. The old stacking table read every one of these as its bare base and
//          fit none.
//   101    base + level/2. Both old tables agreed.
//   102..105  base + 1, 2, 3, 4 x level. Both old tables agreed.
//   107, 108  NOT A LEVEL FORMULA: EQEmu reads them as a change per tick of the buff's age, and the
//          one castable row that uses one says the same thing in words (`Torment of Argli`, code
//          108 on INT and WIS: "effect increases over time"). No castable row uses 107. The old
//          stacking table read them as level/5 and level/4 with nothing behind it; they read as
//          unknown here (the base), as the figures table always did.
//   109    base + level/4: 42 lines (`Brilliance` 12 (L44) to 14 (L52), `Cassindra's Elegy`, the
//          druid and magician damage shields). The old stacking table's level/3 fit one, and that
//          one fits level/4 as well (`Shield of Fire`, 5 (L8) to 6 (L12)).
//   110    base + level/5: 8 lines (`Psalm of Warmth` damage shield 6 (L25) to 13 (L60), base 1;
//          `Cannibalize` 20 (L24) to 28 (L60), base 16; `Crission's Pixie Strike`). The old stacking
//          table's level/2 fit none, and neither does EQEmu's level/6. `Hymn of Restoration`'s
//          flat `9 per tick` (base 1) fits level/5 at 40 to 44 and level/6 at 48 to 53: one point
//          at an unstated level, which cannot outvote eight two-point ramps.
//   111..114  base + 6 x (level - 16), 8 x (level - 24), 10 x (level - 34), 15 x (level - 44),
//          EQEmu's offsets, and never below the base (the step is held at 0 under its start
//          level, unmeasured). No wiki page states a ramp for one (the Rune and -skin pages print
//          `UNKNOWN CALC 111`), so the evidence is the CAPS: the 21 castable code-111 damage rows
//          (seven spells, three ranks each) all leave a gap between base and cap that is a multiple
//          of 6, and 18 of them reach the cap at levels 103 to 113 under 6 x (level - 16), a few
//          levels above the spell's own 98 to 108 (`Stifle` 522 at 103, `Drown` 552 at 108,
//          `Strangulate` 582 at 113); the old stacking table's 3 x level reaches them at 174 to
//          194, past any level cap. (`Friendly Pet Heal`'s gaps fit neither.) The classic rows
//          (`Rune I` to `IV`, `Shieldskin` to `Diamondskin`, `Katta's Song of Sword Dancing`) cap
//          within ten levels of the spell either way.
//   119    base + level/8: 5 lines (`Cassindra's Chorus of Clarity` 5 (L32) to 7 (L48), `Boon of
//          the Clear Mind`, `Solon's Song of the Sirens`). The old stacking table read the base.
//   121    base + level/3: 8 lines (`Enlightenment` 20 (L57) to 22 (L65), `Fufil's Curtailing
//          Chant`, `Shield of the Magi`). The old stacking table read the base.
//   139    base + (level - 30)/2 above level 30: 3 lines, every one stated (`Chloroplast` 10 (L39)
//          to 16 (L50) on both its hitpoint and its endurance slots, `Pack Chloroplast` 13 (L45)
//          to 16 (L50)), and the owner's own character sheet (2026-09-10: Chloroplast at level 50
//          moved Combat HP Regen 88 -> 104, 16 over a base of 6). The old stacking table's level/5
//          gave the 16 at 50 and 13 at 39 where the page says 10; the figures table did not read it.
//
// Every other code reads as UNKNOWN (`formulaUnknown`, the base): 123 (the client's random between
// base and max), 144, the 4xxx family. A guessed curve is worse than a base that says it is one.
//
// THE MAGNITUDE IS GROWN AND THE SIGN RE-APPLIED AFTER, EQEmu's own shape: `|base| + gain`, capped
// at `|max|`, then the base's sign. Adding the gain to a negative base directly would make a debuff
// weaker with caster level and eventually flip it positive. All arithmetic is integer, like the
// client's: each gain is floored before it is added.
//
// AND `max` CAPS ONLY A FORMULA THAT GROWS. On a flat slot (code 100, or 0) the column carries
// something else, and reading it as a cap turns the slot into nonsense. Census of the castable rows
// whose flat slot states a `max` below its base (owner's install, 2026-11-30): 5,440 slots over 28
// effects, and on none is it a magnitude cap: a stun's level limit (effect 21, `Force Strike` 1000
// / 55, the column that holds Mesmerization's "up to level 55"), an illusion's race against a small
// number (58, `Wolf Form` 796 / 3), a proc's spell id against one (85, `Spirit of the Blizzard`
// 2721 / 3). None is a hitpoint or resist slot, so no figure moves; the stacking check always read
// these flat (it fell back to the bare base for code 100), and capping them would re-decide 1,131
// of its verdicts (every illusion tying at 3) on a column that is not a cap.
//
// Pure, no imports: the node tests, main and the renderer all read this one copy.

/** Codes below this ARE the per-level multiplier (`base + calc x level`). */
const CALC_TABLE_FLOOR = 100

/** The level an offset formula (111..114) starts growing from, and how much it adds a level after it. */
const offset = (perLevel: number, from: number) => (level: number): number =>
  level > from ? perLevel * (level - from) : 0

/** `calc` -> what it adds to `|base|` at a caster level. See the header for the evidence per code. */
const LEVEL_GAIN: Readonly<Record<number, (level: number) => number>> = {
  100: () => 0,
  101: (level) => Math.floor(level / 2),
  102: (level) => level,
  103: (level) => 2 * level,
  104: (level) => 3 * level,
  105: (level) => 4 * level,
  109: (level) => Math.floor(level / 4),
  110: (level) => Math.floor(level / 5),
  111: offset(6, 16),
  112: offset(8, 24),
  113: offset(10, 34),
  114: offset(15, 44),
  119: (level) => Math.floor(level / 8),
  121: (level) => Math.floor(level / 3),
  139: (level) => (level > 30 ? Math.floor((level - 30) / 2) : 0)
}

/** The gain function for a code, or undefined where this file will not guess one. */
function gainOf(calc: number): ((level: number) => number) | undefined {
  if (Number.isInteger(calc) && calc >= 0 && calc < CALC_TABLE_FLOOR) return (level) => calc * level
  return LEVEL_GAIN[calc]
}

/**
 * Does this code grow with the caster's level? `null` where the code is unknown, `false` for the
 * flat ones (0 and 100), `true` for every curve the table models.
 */
export function calcScales(calc: number): boolean | null {
  if (gainOf(calc) === undefined) return null
  return calc !== 0 && calc !== 100
}

/** A slot's MAGNITUDE at a level: never negative, and honest about a code it cannot read. */
export function calcMagnitude(
  base: number,
  calc: number,
  max: number,
  level: number
): { amount: number; formulaUnknown: boolean } {
  const magnitude = Math.abs(base)
  const gain = gainOf(calc)
  if (gain === undefined) return { amount: magnitude, formulaUnknown: true }
  if (calcScales(calc) === false) return { amount: magnitude, formulaUnknown: false }
  const cap = Math.abs(max)
  const raw = magnitude + Math.floor(gain(level))
  return { amount: cap > 0 && raw > cap ? cap : raw, formulaUnknown: false }
}

/** A slot's SIGNED value at a level: the magnitude above, with the base's sign. An unknown code reads as its base. */
export function calcSpellValue(base: number, calc: number, max: number, level: number): number {
  const { amount } = calcMagnitude(base, calc, max, level)
  return base < 0 ? -amount : amount
}
