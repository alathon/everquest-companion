// itemNotUpgradeable.ts — the items that cannot be leveled up at all (no +1..+10, no Amplification +11, no motes).
//
// Owner's game ruling, 2026-12-13, from playing: "Juggernaut's trinket and the other trinket from that reward chest
// are NOT mote-able, they are not able to be leveled up at all." Juggernaut's Trinket is confirmed (it drops from the
// Karnor's Castle Chest). The second trinket from that chest is NOT yet named by the owner: he recalls one with two
// exaltation slots and nothing else, and Curio of Rage (ATTACK 35, no exaltation slots) does not match that in our
// data, so it is NOT listed. Add it when he names it.
//
// One list, one rule. `withUpgradeRule` stamps the flag where a block meets its item (as `withPenaltyRule` does the
// penalty class); `scaleStatBlock` and `scaleGearStats` then leave a flagged item at its base numbers at any tier,
// the Void motes list skips it, and the item card shows no slider for it. Add a name here only on the owner's word.

import { itemBaseName, type ItemStatBlock } from './itemStats'

const NOT_UPGRADEABLE: ReadonlySet<string> = new Set(["juggernaut's trinket"])

/** Whether the item named (` +N` or not, any case) can never be upgraded. */
export function isNotUpgradeable(name: string): boolean {
  return NOT_UPGRADEABLE.has(itemBaseName(name).toLowerCase())
}

/** The block carrying the item's upgrade rule; the same block (by identity) when nothing changes. */
export function withUpgradeRule(block: ItemStatBlock, name: string): ItemStatBlock {
  const fixed = isNotUpgradeable(name)
  if (fixed === (block.notUpgradeable === true)) return block
  if (fixed) return { ...block, notUpgradeable: true }
  const { notUpgradeable: _old, ...rest } = block
  return rest
}
