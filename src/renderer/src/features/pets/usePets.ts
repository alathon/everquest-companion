// pets/usePets.ts: the Pets tab's inputs: the newest `/pet inventory check` (kept per character so
// an archived log does not lose it), the character's own inventory dump, the gear index, the
// loadout, the level, the pet spell ranks the log saw, and the tab's saved choices. The
// derivations are in shared/pets/.

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/types'
import type { PetGearRead } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import { observedRankRow } from '@shared/spellRanks'
import type { PetFamilyId } from '@shared/pets/petFacts'
import type { PetMode } from '@shared/pets/petScore'
import { defaultPetTypes, loadoutClasses, loadoutSince, newerPetGear, petSetup, sanitizePetGear, sanitizePetTypes, type PetSetup } from '@shared/pets/petSetup'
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

/** One live pet of yours, as the combat engine names it. */
export interface OwnPet {
  name: string
  kind: 'summoned' | 'charmed'
}

export interface PetsData {
  character: string | null
  /** your live claimed pets by name; empty when none is claimed yet */
  pets: OwnPet[]
  level: number | null
  mine: ClassAbbr[]
  /** when the loadout those classes come from began (the class detection's current interval), or null */
  mineSince: number | null
  /** your observed rank number of a spell line (the cast line's suffix), or undefined */
  rankOf: (spell: string) => number | undefined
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

/**
 * Your live pets' names, read once from the combat snapshot when the tab opens, again when a new
 * check lands and when the window gets focus: pet names change only on a summon, so the tab does
 * not poll the meter.
 */
function useOwnPets(again: number | undefined): OwnPet[] {
  const [pets, setPets] = useState<OwnPet[]>([])
  const [focus, setFocus] = useState(0)
  useEffect(() => {
    const onFocus = (): void => setFocus((n) => n + 1)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])
  useEffect(() => {
    let alive = true
    window.eq
      .getCombatSnapshot({ maxSegments: 1 })
      .then((s) => {
        if (alive) setPets(s.ownPets ?? [])
      })
      .catch(() => {
        /* no engine yet: no names, the list says so */
      })
    return () => {
      alive = false
    }
  }, [again, focus])
  return pets
}

export function usePets(): PetsData {
  const who = useModule<CharacterSnap>('character')
  const gear = useKeptGear(who)
  const pets = useOwnPets(gear?.ts)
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
  const rankOf = useCallback((spell: string) => observedRankRow(ranks, spell)?.rank, [ranks])
  const setup = useMemo(() => petSetup(typesKey ? (typesKey.split(',') as PetFamilyId[]) : [], mine, level, rankOf), [typesKey, mine, level, rankOf])
  const [tank, setTank] = useBoolPref('eq.pets.tankMode', false)
  const [includeWorn, setIncludeWorn] = useBoolPref('eq.pets.includeWorn', false)
  return {
    character: who?.character?.name ?? null,
    pets,
    level,
    mine,
    mineSince: loadoutSince(combo),
    rankOf,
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
