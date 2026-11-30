// spellSetOverlay.ts - what the Spell set overlay draws, and how it gets there (owner, 2026-11-29,
// fork #13: "make this weird overlay spell thing for that guy as in beta also").
//
// The main window works the three suggested sets out (Buffs, Heals, Damage) with the Spells > Lines
// tab's own classes and level and the same ranking (`suggestSpellSet` in spellSetSuggest.ts, run by
// features/spells/useSpellSetOverlayFeed.ts), and writes them to one localStorage key; the overlay
// window shares that origin's storage, reads the key and follows its `storage` event (the Wiki Gaps
// overlay's arrangement, gapsOverlay.ts). The overlay only picks which of the three to show.
// READ ONLY: nothing is written to the game.
//
// This file is what the overlay bundle imports, so it carries nothing of the ranking.

import type { ClassAbbr } from './classCombo'
import type { SuggestKind, SuggestedSet } from './spellSetSuggest'

export const SPELL_SET_OVERLAY_KEY = 'eq.spellSetOverlay.sets'

/** The overlay's own Buffs / Heals / Damage pick, kept in the same storage (a per-viewer convenience). */
export const SPELL_SET_OVERLAY_KIND_KEY = 'eq.spellSetOverlay.kind'

// SUGGEST_KINDS' own labels, written out so the overlay chunk does not take the ranking module's values.
export const SPELL_SET_OVERLAY_KINDS: readonly { kind: SuggestKind; label: string }[] = [
  { kind: 'buff', label: 'Buffs' },
  { kind: 'heal', label: 'Heals' },
  { kind: 'damage', label: 'Damage' }
]

export interface SpellSetOverlayGem {
  name: string
  iconId?: number
  level: number
  /** false when nothing the log or a saved set shows says you have it */
  seen?: boolean
}

export interface SpellSetOverlaySet {
  gems: SpellSetOverlayGem[]
  /** how many gems a set holds */
  gemCount: number
}

export interface SpellSetOverlayPayload {
  /** false until the main window has worked a set out */
  loaded: boolean
  /** the Lines tab's classes, `CLR/SHM/DRU`; empty when none is picked */
  classes: string
  level: number
  sets: Record<SuggestKind, SpellSetOverlaySet>
}

const NO_SET: SpellSetOverlaySet = { gems: [], gemCount: 0 }

export const EMPTY_SPELL_SET_OVERLAY: SpellSetOverlayPayload = {
  loaded: false,
  classes: '',
  level: 0,
  sets: { buff: NO_SET, heal: NO_SET, damage: NO_SET }
}

/** The payload for these sets: only what the overlay draws, gem by gem. */
export function spellSetOverlayPayload(classes: readonly ClassAbbr[], level: number, sets: readonly SuggestedSet[]): SpellSetOverlayPayload {
  const out: Record<SuggestKind, SpellSetOverlaySet> = { ...EMPTY_SPELL_SET_OVERLAY.sets }
  for (const s of sets) {
    out[s.kind] = {
      gemCount: s.gemCount,
      gems: s.gems.map((g) => ({
        name: g.name,
        ...(g.iconId !== undefined ? { iconId: g.iconId } : {}),
        level: g.level,
        ...(g.seen === false ? { seen: false } : {})
      }))
    }
  }
  return { loaded: true, classes: classes.join('/'), level, sets: out }
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function readGem(v: unknown): SpellSetOverlayGem | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (typeof o.name !== 'string' || o.name === '') return null
  const iconId = num(o.iconId)
  return {
    name: o.name,
    ...(iconId !== undefined ? { iconId } : {}),
    level: Math.max(0, Math.floor(num(o.level) ?? 0)),
    ...(o.seen === false ? { seen: false } : {})
  }
}

function readSet(v: unknown): SpellSetOverlaySet {
  if (typeof v !== 'object' || v === null) return NO_SET
  const o = v as Record<string, unknown>
  const gems = Array.isArray(o.gems) ? o.gems.map(readGem).filter((g) => g !== null).slice(0, 60) : []
  return { gems, gemCount: Math.max(gems.length, Math.floor(num(o.gemCount) ?? 0)) }
}

/** The stored payload, rebuilt field by field; anything unreadable is the empty payload. */
export function parseSpellSetOverlay(raw: string | null): SpellSetOverlayPayload {
  if (!raw) return EMPTY_SPELL_SET_OVERLAY
  try {
    const o: unknown = JSON.parse(raw)
    if (typeof o !== 'object' || o === null) return EMPTY_SPELL_SET_OVERLAY
    const p = o as Record<string, unknown>
    const sets = typeof p.sets === 'object' && p.sets !== null ? (p.sets as Record<string, unknown>) : {}
    return {
      loaded: p.loaded === true,
      classes: typeof p.classes === 'string' ? p.classes : '',
      level: Math.max(0, Math.floor(num(p.level) ?? 0)),
      sets: { buff: readSet(sets.buff), heal: readSet(sets.heal), damage: readSet(sets.damage) }
    }
  } catch {
    return EMPTY_SPELL_SET_OVERLAY
  }
}

/** The stored kind pick; Buffs when none was made or it is unreadable. */
export function parseSpellSetOverlayKind(raw: string | null): SuggestKind {
  return raw === 'heal' || raw === 'damage' ? raw : 'buff'
}
