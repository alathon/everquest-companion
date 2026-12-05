// shared/tradeskillSpells.ts — the player spells that make a material (owner, 2026-12-04: "you
// still haven't fixed the Vial of Distilled Mana, but you tell me it's crafted"). A recipe page
// can call a material "Crafted, Summoned" when no recipe makes it: an Enchanter's Distill Mana
// does. The spell data states it as an effect, `Summon Item: Vial of Distilled Mana` (or
// `... x 5` for the mass version), and who casts it at what level in its `classes` bullets.
//
// Main joins the spells to the materials once, when it builds the book (main/tradeskillBook.ts);
// the screens read `BookMaterial.spells` and say "Made by spell: Distill Mana (Enchanter, level
// 38)" with the spell's own page a click away. An NPC-only spell (no class states a level) makes
// nothing a player can use and is left out.

import type { BookSpell } from './tradeskillBook'
import { classDisplayName, parseSpellClasses } from './spellLevels'

/** What the join reads of a spell: the app's spell catalog row (`SpellEntry`) has these. */
export interface SummonSpellRow {
  name: string
  classes?: string
  effects?: readonly string[]
}

const SUMMON = /^Summon Item:\s*(.+?)(?:\s+x\s*\d+)?\s*$/i

/** The item a spell effect summons ("Summon Item: Vial of Distilled Mana x 5"), or null for any other effect. */
export function summonedItem(effect: string): string | null {
  const found = SUMMON.exec(effect.trim())
  return found === null ? null : found[1]
}

/** Lowest level first, then the spell's name. */
function spellOrder(a: BookSpell, b: BookSpell): number {
  const low = (s: BookSpell): number => Math.min(...s.casters.map((c) => c.level))
  return low(a) - low(b) || a.name.localeCompare(b.name)
}

/**
 * Every summoned item a player can make, by `keyOf(item name)` (the book's material key), with
 * the spells that make it. A spell name the data holds twice is listed once.
 */
export function summonIndex(spells: readonly SummonSpellRow[], keyOf: (item: string) => string): Map<string, BookSpell[]> {
  const out = new Map<string, BookSpell[]>()
  for (const spell of spells) {
    const casters = parseSpellClasses(spell.classes)
    if (casters.length === 0) continue
    for (const effect of spell.effects ?? []) {
      const item = summonedItem(effect)
      if (item === null) continue
      const key = keyOf(item)
      const list = out.get(key) ?? []
      if (!list.some((s) => s.name === spell.name)) list.push({ name: spell.name, casters })
      out.set(key, list)
    }
  }
  for (const list of out.values()) list.sort(spellOrder)
  return out
}

/** "Made by spell:" before one spell, "Made by spells:" before several. */
export function spellMadeLabel(spells: readonly BookSpell[]): string {
  return spells.length === 1 ? 'Made by spell:' : 'Made by spells:'
}

/** Who casts a spell at what level: "(Enchanter, level 38)", "(Cleric, level 29; Shaman, level 29)". */
export function castersText(spell: BookSpell): string {
  return `(${spell.casters.map((c) => `${classDisplayName(c.cls)}, level ${String(c.level)}`).join('; ')})`
}

/** The whole line as text: "Made by spell: Distill Mana (Enchanter, level 38)"; '' for none. */
export function spellMadeText(spells: readonly BookSpell[]): string {
  if (spells.length === 0) return ''
  return `${spellMadeLabel(spells)} ${spells.map((s) => `${s.name} ${castersText(s)}`).join(', ')}`
}
