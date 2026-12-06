// pets/petRules.ts: the Pet facts section's rows: each pet type at the level you cast, and the
// rules the tab leans on, each with how sure we are and the evidence (the mockup's "Rules the tab
// leans on", updated with the owner's test of 2026-12-04).

import type { ClassAbbr } from '../classCombo'
import { PET_FAMILIES, petBaseHit, petDualWield, petLevelOf, petRankOf, petTierAt, type PetFamily, type PetTier } from './petFacts'

/** Does the pet dual wield yet at its level: from the Pet Guide's start levels, "unknown" where it says "?". */
export type DualsYet = 'yes' | 'no' | 'unknown'

export interface PetFactRow {
  family: PetFamily
  /** the spell a character of the chosen level casts */
  tier: PetTier
  /** you have the class that summons it */
  yours: boolean
  /** your own rank of that spell from the log ("You begin casting Frenzied Spirit X."), or null */
  ownRank: number | null
  /** the rank the row is read at (the slider) */
  rank: number
  /** spell pet level + rank, capped at the chosen level */
  petLevel: number
  /** fist damage after the mote modifier, base x (1 + rank/10) */
  damage: number
  dualsYet: DualsYet
}

/** What the Pet facts table reads: the chosen level and rank, your classes, your observed ranks. */
export interface PetFactInput {
  mine: readonly ClassAbbr[]
  level: number
  rank: number
  /** the observed rank number of a spell line, or undefined */
  rankOf: (spell: string) => number | undefined
}

function dualsYet(family: PetFamily, tier: PetTier, petLevel: number): DualsYet {
  if (family.dualWieldFrom === null) return 'unknown'
  return petDualWield(family, tier, petLevel) > 0 ? 'yes' : 'no'
}

export function petFactRows({ mine, level, rank, rankOf }: PetFactInput): PetFactRow[] {
  return PET_FAMILIES.map((family) => {
    const tier = petTierAt(family, level)
    const seen = rankOf(tier.spell)
    const petLevel = petLevelOf(tier, rank, level)
    return {
      family,
      tier,
      yours: mine.includes(family.who),
      ownRank: seen === undefined ? null : petRankOf(seen),
      rank,
      petLevel,
      damage: petBaseHit(tier, rank),
      dualsYet: dualsYet(family, tier, petLevel)
    }
  })
}

export type RuleStatus = 'Verified' | 'Seen' | 'Wiki' | 'Game news' | 'Unknown'

export interface PetRule {
  rule: string
  status: RuleStatus
  evidence: string
}

export const PET_RULES: readonly PetRule[] = [
  {
    rule: "A pet uses items its own two classes can wear, or your current loadout's classes can",
    status: 'Verified',
    evidence: "Tested in game 2026-12-04: Sode of Empowerment +6 (MNK) applied with MNK in the loadout (pet STR 222, STA 177, AGI 149, DEX 134) and sat red without it (each 13 lower). A magician's log, 2026-08 to 12, agrees for six pet kinds: at each summon the game refused Wu's Fist of Mastery (MNK) to earth, water, warder, undead and animation pets in loadouts without MNK, and an air pet (WAR/MNK) wore it."
  },
  {
    rule: 'A proc is per copy and can be swapped (the Proc Exaltation socket)',
    status: 'Verified',
    evidence: "Seen in game 2026-12-04: Fangol +10 holds Earthen Blade (Haste, level 25) in its Proc socket instead of Fangol's Breath (level 50)."
  },
  { rule: 'A proc fires only at its required level', status: 'Seen', evidence: "Pet Guide \"Weapon Procs\". A magician's log, 2026-08 to 12: Short Sword of the Ykesha's proc (level 37) fired from Conjuration: Water pets (pet 37) and never from Lesser Conjuration: Water pets (pet 33) the same evening; when the proc is too high the game prints \"Your pet's will is not sufficient to command its weapon.\" (3,271 times in his logs)." },
  { rule: "Pet level is the spell's pet level plus one per rank, capped at yours", status: 'Seen', evidence: "Pet window 2026-12-04: Frenzied Spirit X at 50 gives a level 46 pet (36 + 10). Not capped at the level the log states in a multiclass loadout (the lowest class): a magician's Greater Conjuration VII pets fired a level 37 proc while his log said 17 to 30, so the tab reads your pet from your last summon." },
  { rule: 'Slots: 4, plus MAG 3, BST 3, NEC 2, ENC, DRU, SHM 1; SHD none; 12 at most', status: 'Seen', evidence: 'WAR/MNK/SHM gives 5, and the check lists 5 items.' },
  { rule: 'One item per wear slot (two ears, wrists, rings); with two, the higher AC is worn', status: 'Wiki', evidence: 'Pet Guide "Pet Armor". Not seen in a log.' },
  { rule: 'Delay is fixed per pet; a hit is the fist plus ratio x 28 one hand or x 42.5 two hand', status: 'Seen', evidence: 'Pet Guide "Pet Damage Calculation" (patch 2026-10-13). A log, 2026-12-04: Frenzied Spirit X with Fangol +10 hits at most 231 = bonus 11 + 2 x (40 fist + 70.4).' },
  { rule: 'Beside a two-hander the pet does not swing its off hand', status: 'Seen', evidence: "A log, 2026-11-20 to 12-05: about 30,000 swings of pets holding Fangol +10, all slashes and bashes, not one fist swing. A magician's water and earth pets on Earthshaker's ladder (a two-hander), 2026-08 to 10: 82,501 main-hand swings over 113 pets, no off-hand swing." },
  { rule: "Off-hand swings per main-hand swing follow the guide's Dual Wield measure", status: 'Seen', evidence: "A magician's air pets with two one-hand weapons, 2026-11: 0.32 (Minor Conjuration, guide 34%), 0.51 (Lesser, 50%), 0.57 (Conjuration, 58%); at Greater Conjuration rank X 0.89 (guide 69%), so rank may raise it (10,567 main-hand swings)." },
  { rule: 'With two one-hand weapons each off-hand swing is a full hit (fist + ratio x 28)', status: 'Seen', evidence: "A log, 2026-12-05: Frenzied Spirit X with two Wu's Fist of Mastery +10, off-hand claws top out at 173 = bonus 11 + 2 x (40 fist + 41), the main hand's top (93 without the fist); 16 off-hand swings per 28 main-hand ones (the guide's Dual Wield 55%)." },
  { rule: 'Every pet cleaves: about once every 4 rounds its main-hand weapon hits again (0.25 hits a main-hand swing), with any weapon; the off hand does not join', status: 'Seen', evidence: "A log, 2026-10-06 to 12-05: 19,589 cleave swings at the target per 78,252 main-hand swings of pets holding Fangol +10, a cleave hit the size of a slash; with two Wu's Fist of Mastery +10 26 per about 112, top 173; other players' pets with one-hand pairs cleave every 4 rounds too. Pet Guide: every pet is a Warrior, and Warriors get Cleave at level 5." },
  { rule: 'Give the Primary weapon first, or the pet will not dual wield', status: 'Wiki', evidence: 'Pet Guide "Dual Wielding" note.' },
  { rule: 'CHA does nothing for a pet; INT and WIS give mana only to one that casts', status: 'Wiki', evidence: 'Pet Guide "Pet Equipment Stats". No score counts mana: it adds no melee damage, and how much more a pet casts with it is not measured.' },
  { rule: 'Pet gear stays through death, logout and class changes', status: 'Seen', evidence: "Pet Guide \"Pet Equipment\". Slots past your count turn red. A magician's log, 2026-08 to 12: at every summon and zone-in the game puts the stored items on the new pet and names each one it will not wear (\"Neither you nor your pet has an eligible class to equip ...\", \"Your pet prefers what it already has equipped and declined ...\"); a charmed pet gets them too." },
  { rule: 'From Kunark one pet inventory is copied to every pet', status: 'Game news', evidence: 'Artes page, 2026-11-24 (plans/2026-11-28-kunark/sources.md).' },
  { rule: 'Deity items on pets', status: 'Unknown', evidence: 'The wiki asks the same question; such items carry a deity note.' }
]
