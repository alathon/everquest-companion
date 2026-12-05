// The proc spells the Pet Den tests rank, as the spell lookup answers them (src/main/data/spells.json,
// copied word for word; `nature` is spellDb `spellNature` of the row's spellType).

import type { ProcScale, ProcSpell } from '../src/shared/pets/petProcWorth'

const det = (targetType: string, durationText: string, effects: string[]): ProcSpell => ({ found: true, nature: 'detrimental', targetType, durationText, effects })
const ben = (targetType: string, durationText: string, effects: string[]): ProcSpell => ({ found: true, nature: 'beneficial', targetType, durationText, effects })

export const PROC_SPELLS: Readonly<Record<string, ProcSpell>> = {
  Haste: ben('Self', '3 ticks', ['Increase Attack Speed by 2% (L1) to 35% (L49)']),
  'Boil Blood': det('Single', '42 Sec', ['Decrease Hitpoints by 67 per tick']),
  'Dismiss Summoned': det('Construct/Elemental', 'Instant', ['Decrease Hitpoints by 226 (L23) to 244 (L32)']),
  "Fangol's Breath": det('Single', 'Instant', ['Decrease Hitpoints by 120']),
  Earthquake: det('PB AE', 'Instant', ['Decrease Hitpoints by 214 (L31) to 246 (L39)']),
  'Soul Leech': det('Lifetap', 'Instant', ['Decrease Hitpoints by 75']),
  Ykesha: det('Single', 'Instant', ['Decrease Hitpoints by 75', 'Stun for 0.0 seconds']),
  Torment: det('Single', '1 ticks @L1 to 5 ticks @L10', ['Increase Poison Counter by 1', 'Decrease HP when cast by 20', 'Decrease Hitpoints by 10 per tick']),
  'Yaulp II': ben('Self', 'Permanent', ['Increase AC by 8', 'Increase STR by 20', 'Decrease Stamina Loss by 1']),
  Snare: det('Single', '3 Min', ['Decrease Movement Speed by 40%']),
  Tashania: det('Single', '11 Min', ['Increase Poison Counter by 1', 'Decrease Magic Resist by 31 (L44) to 33 (L48)']),
  Laceration: det('Single', '0:00:24', ['Need More Information'])
}

/** A level 46 pet hitting for 60 a second: about the owner's Frenzied Spirit X with Fangol and the Belt of the Four Winds. */
export const SCALE_46: ProcScale = { level: 46, hitPerSec: 60 }
