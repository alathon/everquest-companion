// pets/usePets.ts: the Pets tab's inputs: the newest `/pet inventory check` (kept per character so
// an archived log does not lose it), the character's own inventory dump, the gear index, the
// loadout, the level, the pet spell ranks the log saw, and the tab's saved choices. The
// derivations are in shared/pets/.

import { useEffect, useMemo } from 'react'
import type { CharacterSnap } from '@shared/types'
import type { PetGearRead } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import { observedRankRow } from '@shared/spellRanks'
import type { PetFamilyId } from '@shared/pets/petFacts'
import type { PetMode } from '@shared/pets/petScore'
import { defaultPetTypes, loadoutClasses, newerPetGear, petSetup, sanitizePetGear, sanitizePetTypes, type PetSetup } from '@shared/pets/petSetup'
import { gearByKey, petWornRows, storageCandidates, type PetCandidate, type PetWornRow } from '@shared/pets/petPlan'
import { ownedProcGems, type OwnedProcGem } from '@shared/pets/petProcs'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useBoolPref, useRawPref } from '../combat/useCombatPrefs'
import { useComboSnap } from '../profiles/ClassComboData'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useGearIndex } from '../gear/gearData'

function parse(raw: string | null): unknown {
  if (raw === null) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export interface PetsData {
  character: string | null
  level: number | null
  mine: ClassAbbr[]
  gear: PetGearRead | null
  worn: PetWornRow[]
  storage: PetCandidate[]
  /** owned Proc Exaltations, for a pet weapon whose proc the pet is too low for */
  gems: OwnedProcGem[]
  /** the inventory dump's time, or null when the character has none */
  dumpAt: string | null
  ready: boolean
  types: PetFamilyId[]
  setTypes: (ids: PetFamilyId[]) => void
  setup: PetSetup
  mode: PetMode
  setMode: (m: PetMode) => void
  includeWorn: boolean
  setIncludeWorn: (v: boolean) => void
}

/** The kept check for one character: `eq.pets.gear.<server>.<name>`. */
const gearKey = (c: CharacterSnap['character']): string => (c ? `eq.pets.gear.${c.server}.${c.name}` : 'eq.pets.gear.none')

/** The newest check: the stored one or the log's, and the log's is written down when newer. */
function useKeptGear(who: CharacterSnap | null): PetGearRead | null {
  const [raw, setRaw] = useRawPref(gearKey(who?.character ?? null))
  const stored = useMemo(() => sanitizePetGear(parse(raw)), [raw])
  const live = who?.petGear
  const gear = newerPetGear(stored, live)
  useEffect(() => {
    if (who?.character && live && (stored === null || live.ts > stored.ts)) setRaw(JSON.stringify(live))
  }, [who?.character, live, stored, setRaw])
  return gear
}

export function usePets(): PetsData {
  const who = useModule<CharacterSnap>('character')
  const gear = useKeptGear(who)
  const combo = useComboSnap()
  const ranks = useObservedSpellRanks()
  const { sheet, ready: sheetReady } = useCharacterSheet()
  const index = useGearIndex()
  const level = who?.level?.level ?? null
  const mine = useMemo(() => loadoutClasses(combo), [combo])
  const byKey = useMemo(() => gearByKey(index.rows), [index.rows])
  const worn = useMemo(() => petWornRows(gear, byKey), [gear, byKey])
  const storage = useMemo(() => storageCandidates(sheet?.carry.rows ?? [], byKey), [sheet, byKey])
  const gems = useMemo(() => ownedProcGems(sheet?.carry.rows ?? [], byKey), [sheet, byKey])

  const [typesRaw, setTypesRaw] = useRawPref('eq.pets.types')
  const picked = useMemo(() => sanitizePetTypes(parse(typesRaw)), [typesRaw])
  const types = picked ?? defaultPetTypes(mine, level)
  const typesKey = types.join(',')
  const setup = useMemo(
    () => petSetup(typesKey ? (typesKey.split(',') as PetFamilyId[]) : [], mine, level, (spell) => observedRankRow(ranks, spell)?.rank),
    [typesKey, mine, level, ranks]
  )
  const [tank, setTank] = useBoolPref('eq.pets.tankMode', false)
  const [includeWorn, setIncludeWorn] = useBoolPref('eq.pets.includeWorn', false)
  return {
    character: who?.character?.name ?? null,
    level,
    mine,
    gear,
    worn,
    storage,
    gems,
    dumpAt: sheet?.loadedAt ?? null,
    ready: sheetReady && index.ready,
    types,
    setTypes: (ids) => setTypesRaw(JSON.stringify(ids)),
    setup,
    mode: tank ? 'tank' : 'damage',
    setMode: (m) => setTank(m === 'tank'),
    includeWorn,
    setIncludeWorn
  }
}
