// pets/PetExaltationsData.ts: the Exaltations section's inputs: the pet items (Best gear's picks or
// what the pet wears), their sockets from your inventory dump, the exaltations you own, the worn
// effects' spell lines (one lookup per name, kept for the session), the advice and the Proc
// Exaltations to go get. Every derivation
// is in shared/pets/petExalt*.ts.

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CarryRow } from '@shared/carryAll'
import { petSlotCount } from '@shared/pets/petFacts'
import { gearByKey } from '@shared/pets/petPlan'
import { exaltPicks, ownedGems, petExaltItems, type ExaltView, type OwnedGem, type PetExaltItem } from '@shared/pets/petExalt'
import { procAdvice, type AdviceContext, type ProcAdvice } from '@shared/pets/petExaltAdvice'
import { placedOfItems, wornAdvice, wornGemRows, wornSpellNames, type WornAdvice, type WornContext, type WornGemRow } from '@shared/pets/petExaltWorn'
import { procWish, type ProcWish } from '@shared/pets/petExaltWish'
import { useRawPref } from '../combat/useCombatPrefs'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useEraHidden, useGearIndex } from '../gear/gearData'
import type { PetsData } from './usePets'

const NO_ROWS: readonly CarryRow[] = []

export interface PetExaltData {
  view: ExaltView
  setView: (v: ExaltView) => void
  items: PetExaltItem[]
  gems: OwnedGem[]
  procs: ProcAdvice[]
  worn: WornAdvice[]
  wornGems: WornGemRow[]
  /** Proc Exaltations to go get */
  wish: ProcWish
  ac: AdviceContext
}

/** Which pet items the section shows, remembered: Best gear's (the default) or what the pet wears. */
function useExaltView(): [ExaltView, (v: ExaltView) => void] {
  const [raw, setRaw] = useRawPref('eq.pets.exaltView')
  return [raw === 'now' ? 'now' : 'best', (v) => setRaw(v)]
}

/** Spell effect lines by name, kept for the session: worn effects never change while the app runs. */
const SPELL_LINES = new Map<string, readonly string[]>()

/** The effect lines of these spells, looked up once each; the answer function changes when a lookup lands. */
function useSpellLines(names: readonly string[]): (spell: string) => readonly string[] | undefined {
  const [version, setVersion] = useState(0)
  const key = names.join('|')
  useEffect(() => {
    const missing = key === '' ? [] : key.split('|').flatMap((n) => (SPELL_LINES.has(n) ? [] : [n]))
    if (missing.length === 0) return
    let alive = true
    void Promise.all(
      missing.map((n) =>
        window.eq
          .lookupSpell(n)
          .then((d) => SPELL_LINES.set(n, d.effects ?? []))
          .catch(() => SPELL_LINES.set(n, []))
      )
    ).then(() => {
      if (alive) setVersion((v) => v + 1)
    })
    return () => {
      alive = false
    }
  }, [key])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` is the signal that the cache grew
  return useCallback((spell: string) => SPELL_LINES.get(spell), [version])
}

export function usePetExalt(d: PetsData): PetExaltData {
  const [view, setView] = useExaltView()
  const { sheet } = useCharacterSheet()
  const index = useGearIndex()
  const byKey = useMemo(() => gearByKey(index.rows), [index.rows])
  const carry = sheet?.carry.rows ?? NO_ROWS
  const gems = useMemo(() => ownedGems(carry, byKey), [carry, byKey])
  const { ctx, rule, petLevel } = d.setup
  const slots = petSlotCount(d.mine)
  const items = useMemo(() => {
    const picks = exaltPicks({ worn: d.worn, storage: d.storage, rule, includeWorn: d.includeWorn, slots, mode: d.mode, ctx }, view)
    return petExaltItems(picks, carry, gems)
  }, [d.worn, d.storage, rule, d.includeWorn, slots, d.mode, ctx, view, carry, gems])
  const ac = useMemo<AdviceContext>(() => ({ petLevel, rule, dualWield: ctx.dw > 0 }), [petLevel, rule, ctx.dw])
  const procs = useMemo(() => procAdvice(items, gems, ac), [items, gems, ac])
  const names = useMemo(() => wornSpellNames(items, gems), [items, gems])
  const effectsOf = useSpellLines(names)
  const wc = useMemo<WornContext>(() => ({ ...ac, effectsOf, mode: d.mode, ctx, placed: placedOfItems(items) }), [ac, effectsOf, d.mode, ctx, items])
  const worn = useMemo(() => wornAdvice(items, gems, wc), [items, gems, wc])
  const wornGems = useMemo(() => wornGemRows(items, gems, wc), [items, gems, wc])
  const { eraHidden } = useEraHidden()
  const wish = useMemo(() => procWish({ index: index.rows, gems, storage: d.storage, items, ac, hidden: eraHidden }), [index.rows, gems, d.storage, items, ac, eraHidden])
  return { view, setView, items, gems, procs, worn, wornGems, wish, ac }
}
