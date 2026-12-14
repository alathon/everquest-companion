// pets/PetExaltationsData.ts: the Exaltations section's inputs: the pet items (what the pet wears,
// from its `/pet inventory check`; Best gear's picks only while there is no check), Best gear's picks
// not on the pet yet as their own list (owner, 2026-12-06: the section "seems to show the items that
// are RECOMMENDED and not the items that are on the pet"), their sockets from your inventory dump (the pet's own items left out while it
// is a socket readout's, usePets `carry`), the exaltations you own, the worn
// and proc effects' spells (one lookup per name, kept for the session; the procs rank by what they
// do, shared/pets/petProcWorth.ts), the advice and the Proc Exaltations to go get. Every derivation
// is in shared/pets/petExalt*.ts. Best gear's proc swap list reads the same worth (`useProcWorth`).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { gearByKey } from '@shared/pets/petPlan'
import { ownedGems, petExaltItems, picksToGive, type OwnedGem, type PetExaltItem } from '@shared/pets/petExalt'
import { procAdvice, type AdviceContext, type ProcAdvice } from '@shared/pets/petExaltAdvice'
import { placedOfItems, wornAdvice, wornGemRows, wornSpellNames, type WornAdvice, type WornContext, type WornGemRow } from '@shared/pets/petExaltWorn'
import { procSpellNames, procWish, procWishCandidates, type ProcWish } from '@shared/pets/petExaltWish'
import { procScale, procWorthOf, type ProcScale, type ProcSpell, type ProcWorthOf } from '@shared/pets/petProcWorth'
import type { Placed } from '@shared/pets/petScore'
import { useEraHidden, useGearIndex, useLeftOut } from '../gear/gearData'
import { useEraView } from '../../lib/useEraFilter'
import type { GearRow } from '@shared/planner/gear'
import { usePetPlan } from './usePetPlan'
import type { PetsData } from './usePets'

export interface PetExaltData {
  /** the items the advice reads: what the pet wears, or Best gear's picks while there is no check */
  items: PetExaltItem[]
  /** true when `items` is what the pet wears (a check exists) */
  onPet: boolean
  /** Best gear's picks that are not on the pet: the recommendations, shown apart */
  recommended: PetExaltItem[]
  gems: OwnedGem[]
  procs: ProcAdvice[]
  worn: WornAdvice[]
  wornGems: WornGemRow[]
  /** Proc Exaltations to go get */
  wish: ProcWish
  ac: AdviceContext
  /** what each proc does for the pet */
  worthOf: ProcWorthOf
}

/** Spell facts by name, kept for the session: a spell's lines never change while the app runs. */
const SPELLS = new Map<string, ProcSpell>()
const NOT_FOUND: ProcSpell = { found: false, nature: 'unknown', effects: [] }

/** The facts of these spells, looked up once each; the answer function changes when a lookup lands. */
function useSpellFacts(names: readonly string[]): (spell: string) => ProcSpell | undefined {
  const [version, setVersion] = useState(0)
  const key = names.join('|')
  useEffect(() => {
    const missing = key === '' ? [] : key.split('|').flatMap((n) => (SPELLS.has(n) ? [] : [n]))
    if (missing.length === 0) return
    let alive = true
    void Promise.all(
      missing.map((n) =>
        window.eq
          .lookupSpell(n)
          .then((d) => SPELLS.set(n, { found: d.found, effects: d.effects ?? [], targetType: d.targetType, nature: d.nature, durationText: d.durationText }))
          .catch(() => SPELLS.set(n, NOT_FOUND))
      )
    ).then(() => {
      if (alive) setVersion((v) => v + 1)
    })
    return () => {
      alive = false
    }
  }, [key])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` is the signal that the cache grew
  return useCallback((spell: string) => SPELLS.get(spell), [version])
}

/** What each of these procs does for the pet at this scale (pet level, melee damage per second). */
export function useProcWorth(names: readonly string[], scale: ProcScale): ProcWorthOf {
  const spellOf = useSpellFacts(names)
  return useMemo(() => procWorthOf(spellOf, scale), [spellOf, scale])
}

/** The scale a proc's worth is read at, for these pets and the items they would wear. */
export function usePetProcScale(d: PetsData, placed: readonly Placed[]): ProcScale {
  const { ctx, petLevel, pets } = d.setup
  return useMemo(() => procScale(petLevel, ctx, pets.map((p) => p.tier.delay), placed), [petLevel, ctx, pets, placed])
}

export function usePetExalt(d: PetsData): PetExaltData {
  const index = useGearIndex()
  const byKey = useMemo(() => gearByKey(index.rows), [index.rows])
  const carry = d.carry
  const gems = useMemo(() => ownedGems(carry, byKey), [carry, byKey])
  const { ctx, rule, petLevel } = d.setup
  const plan = usePetPlan(d)
  const onPet = d.gear !== null
  const items = useMemo(() => petExaltItems(onPet ? plan.current : plan.picks, carry, gems), [onPet, plan, carry, gems])
  const recommended = useMemo(() => petExaltItems(picksToGive(plan.picks), carry, gems), [plan, carry, gems])
  const ac = useMemo<AdviceContext>(() => ({ petLevel, rule, dualWield: ctx.dw > 0 }), [petLevel, rule, ctx.dw])
  const placed = useMemo(() => placedOfItems(items), [items])
  const { eraHidden: currentEra } = useEraHidden()
  // The Pet Den's Era menu leaves out the unticked releases here too (owner, 2026-12-14).
  const leftOut = useLeftOut(useEraView('pets', false))
  const eraHidden = useMemo(() => (leftOut === undefined ? currentEra : (row: GearRow): boolean => currentEra(row) || leftOut(row)), [currentEra, leftOut])
  const wishInput = useMemo(() => ({ index: index.rows, gems, storage: d.storage, items, ac, hidden: eraHidden }), [index.rows, gems, d.storage, items, ac, eraHidden])
  const cands = useMemo(() => procWishCandidates(wishInput), [wishInput])
  // One lookup list for both kinds: the procs' spells and the worn effects'.
  const names = useMemo(() => [...new Set([...procSpellNames(cands, gems), ...wornSpellNames(items, gems)])], [cands, gems, items])
  const spellOf = useSpellFacts(names)
  const scale = usePetProcScale(d, placed)
  const worthOf = useMemo(() => procWorthOf(spellOf, scale), [spellOf, scale])
  const procs = useMemo(() => procAdvice(items, gems, ac, worthOf), [items, gems, ac, worthOf])
  const wish = useMemo(() => procWish(cands, wishInput, worthOf), [cands, wishInput, worthOf])
  const effectsOf = useCallback((spell: string) => spellOf(spell)?.effects, [spellOf])
  const wc = useMemo<WornContext>(() => ({ ...ac, effectsOf, mode: d.mode, ctx, placed }), [ac, effectsOf, d.mode, ctx, placed])
  const worn = useMemo(() => wornAdvice(items, gems, wc), [items, gems, wc])
  const wornGems = useMemo(() => wornGemRows(items, gems, wc), [items, gems, wc])
  return { items, onPet, recommended, gems, procs, worn, wornGems, wish, ac, worthOf }
}
