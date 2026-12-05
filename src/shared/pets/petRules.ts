// pets/petRules.ts: the Pet facts section's rows: each pet type at the level you cast, and the
// rules the tab leans on, each with how sure we are and the evidence (the mockup's "Rules the tab
// leans on", updated with the owner's test of 2026-12-04).

import type { ClassAbbr } from '../classCombo'
import { PET_FAMILIES, petTierAt, type PetFamily, type PetTier } from './petFacts'

export interface PetFactRow {
  family: PetFamily
  tier: PetTier
  /** you have the class that summons it */
  yours: boolean
}

export function petFactRows(mine: readonly ClassAbbr[], level: number | null): PetFactRow[] {
  return PET_FAMILIES.map((family) => ({ family, tier: petTierAt(family, level), yours: mine.includes(family.who) }))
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
    evidence: 'Owner test 2026-12-04: Sode of Empowerment +6 (MNK) applied with MNK in the loadout (pet STR 222, STA 177, AGI 149, DEX 134) and sat red without it (each 13 lower).'
  },
  {
    rule: 'A proc is per copy and can be swapped (the Proc Exaltation socket)',
    status: 'Verified',
    evidence: "Owner 2026-12-04: Fangol +10 holds Earthen Blade (Haste, level 25) in its Proc socket instead of Fangol's Breath (level 50)."
  },
  { rule: 'A proc fires only at its required level', status: 'Wiki', evidence: 'Pet Guide "Weapon Procs": pets use procs "so long as they meet the minimum required level".' },
  { rule: "Pet level is the spell's pet level plus one per rank, capped at yours", status: 'Seen', evidence: 'Pet window 2026-12-04: Frenzied Spirit X at 50 gives a level 46 pet (36 + 10).' },
  { rule: 'Slots: 4, plus MAG 3, BST 3, NEC 2, ENC, DRU, SHM 1; SHD none; 12 at most', status: 'Seen', evidence: 'WAR/MNK/SHM gives 5, and the check lists 5 items.' },
  { rule: 'One item per wear slot (two ears, wrists, rings); with two, the higher AC is worn', status: 'Wiki', evidence: 'Pet Guide "Pet Armor". Not seen in a log.' },
  { rule: 'Delay is fixed per pet; a weapon adds ratio x 28 one hand or x 42.5 two hand', status: 'Wiki', evidence: 'Pet Guide "Pet Damage Calculation" (patch 2026-10-13).' },
  { rule: 'Give the Primary weapon first, or the pet will not dual wield', status: 'Wiki', evidence: 'Pet Guide "Dual Wielding" note.' },
  { rule: 'CHA does nothing for a pet; INT and WIS only for one that casts', status: 'Wiki', evidence: 'Pet Guide "Pet Equipment Stats".' },
  { rule: 'Pet gear stays through death, logout and class changes', status: 'Wiki', evidence: 'Pet Guide "Pet Equipment". Slots past your count turn red.' },
  { rule: 'From Kunark one pet inventory is copied to every pet', status: 'Game news', evidence: 'Artes page, 2026-11-24 (plans/2026-11-28-kunark/sources.md).' },
  { rule: 'Deity items on pets', status: 'Unknown', evidence: 'The wiki asks the same question; such items carry a deity note.' }
]
