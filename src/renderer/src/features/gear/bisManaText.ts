// gear/bisManaText.ts: THE WORDS FOR THE TWO MANA STATS on the Best in slot tab (owner, 2026-12-16: "let's split Mana (with
// INT/WIS) into two options: Mana(with INT) and Mana(with WIS)"; `planner/tierChips.ts`). Pure, read by `bisText.ts`.

import { MANA_CHIPS, chipLabel, isManaChip, laneOf, lowerMana, type ManaChip, type ScoredChip, type TierBoard } from '../../../../shared/planner/tierChips'
import type { GearRow, GearStatKey } from '../../../../shared/planner/gear'
import type { Conversions } from '../../../../shared/planner/tierWeights'

/** The attribute a Mana chip counts. */
export const manaAttribute = (chip: ManaChip): 'INT' | 'WIS' => (chip === 'MANA_INT' ? 'INT' : 'WIS')

const perPointOf = (chip: ManaChip, conv: Conversions): number => (chip === 'MANA_INT' ? conv.manaPerInt : conv.manaPerWis)

/** `WIS 15`, `INT 15`: the attributes inside a Mana term, both while the two Mana chips are one stat. */
export function manaParts(stats: GearRow['stats'], chip: ScoredChip): string[] {
  const attributes = chip === 'MANA' ? (['WIS', 'INT'] as const) : isManaChip(chip) ? [manaAttribute(chip)] : []
  return attributes.flatMap((a) => (stats[a] === undefined ? [] : [`${a} ${String(stats[a])}`]))
}

/** The hover of a Mana chip whose attribute gives these classes no mana: what is left of it. */
export function noManaText(chip: ScoredChip, conv: Conversions): string | undefined {
  if (!isManaChip(chip) || perPointOf(chip, conv) > 0) return undefined
  return `Your classes get no mana from ${manaAttribute(chip)}: this counts an item's plain Mana only.`
}

/** A Mana chip's menu: its own attribute, and that plain Mana counts once. `source` credits the client's own table. */
export function manaHint(chip: ManaChip, conv: Conversions, source: string): string {
  const attribute = manaAttribute(chip)
  const own = noManaText(chip, conv) ?? `Plain Mana, and ${perPointOf(chip, conv).toFixed(1)} mana a point of ${attribute} (the stat between 100 and 200). ${attribute} does nothing else for damage.${source}`
  return `${own} With both Mana stats in a tier, plain Mana counts once, at the higher one; the other adds only its attribute. A cap or target is on all your Mana.`
}

/** The same for both chips in one lane, where the hover shows one Mana row. */
export function bothManaHint(conv: Conversions, source: string): string {
  const p = [conv.manaPerWis > 0 ? `WIS ${conv.manaPerWis.toFixed(1)}` : '', conv.manaPerInt > 0 ? `INT ${conv.manaPerInt.toFixed(1)}` : ''].filter((s) => s !== '')
  return p.length > 0
    ? `Includes ${p.join(' and ')} mana a point (the stat between 100 and 200). INT and WIS do nothing else for damage.${source}`
    : 'No picked class gets mana from INT or WIS.'
}

/** The Mana chips in a lane; both with neither in one. */
function placedMana(board: TierBoard): readonly ManaChip[] {
  const placed = MANA_CHIPS.filter((c) => board[c] !== 'Off')
  return placed.length === 0 ? MANA_CHIPS : placed
}

/** The item stats the board's Mana is made of; both attributes with no board. */
export function manaStats(board: TierBoard | undefined): readonly GearStatKey[] {
  const placed = board === undefined ? MANA_CHIPS : placedMana(board)
  return ['MP', ...(['WIS', 'INT'] as const).filter((a) => placed.includes(`MANA_${a}`))]
}

/** The Mana row of the totals: one row, one total, one target; its hover says the lanes when the two chips differ. */
export function manaRowName(board: TierBoard): { label: string; labelWhy?: string } {
  const placed = placedMana(board)
  if (placed.length === 1) return { label: chipLabel(placed[0]) }
  if (lowerMana(board) === undefined) return { label: chipLabel('MANA') }
  const lanes = placed.map((c) => `${chipLabel(c)} is in ${board[c]}`).join(', ')
  return { label: chipLabel('MANA'), labelWhy: `All the Mana together. ${lanes}; plain Mana counts once, in ${laneOf(board, 'MANA')}.` }
}
