// gear/useWornUpgrades.ts — "IS THIS AN UPGRADE FOR ME?" for any item, from the Best in slot board (owner, 2026-12-14,
// the Zone page's mob cards and Loot here; requirements/map-improvements.md).
//
// It reads the Best in slot tab's own sheet (useBisSheet.ts: the board, classes, level, caps, buffs, the upgrade slider,
// the worn join) and asks `planner/bisUpgrade.wornUpgrade` of each item: its score in a cell it fits against what is
// worn there, beside the sheet's cell. So "+12.3 Chest" here is the same number the Best in slot tab's hover would give.
//
// WHO MAY WEAR IT is the sheet's gate minus Obtainable: the picked classes and the deity (`usableBy`), the excluded
// list, and the Best in slot Era menu (`listed`). Obtainable is left out on purpose: a player looking at a zone's loot
// is asking about that zone, whatever level the Best in slot tab is set to.
//
// NO DUMP, NO UPGRADES. Without `/outputfile inventory` nothing is known to be worn, and every item would beat a bare
// slot; `hasDump` false makes `of` answer nothing and the caller say which command fills it.

import { useMemo } from 'react'
import type { LootUpgrade } from '@shared/lootHere'
import { usableBy } from '@shared/planner/bisSheet'
import { wornUpgrade, type UpgradeAsk } from '@shared/planner/bisUpgrade'
import type { GearRow } from '@shared/planner/gear'
import { planSlotLabel } from '@shared/planner/types'
import { useExcludedItems } from './excludedItems'
import { useLockedItems } from './lockedItems'
import { useBisPrefs } from './useBisData'
import { useBisInputs, useBisSheet } from './useBisSheet'

export interface WornUpgrades {
  /** the item (by `itemKey`) beats what is worn: by how much and where; undefined when it does not, or cannot be told */
  of: (key: string) => LootUpgrade | undefined
  /** this character has an inventory export; false: nothing is known to be worn */
  hasDump: boolean
  /** the item data has been read */
  ready: boolean
}

/** The board's answer for every item, worked out on first ask and kept until the sheet moves. */
export function useWornUpgrades(): WornUpgrades {
  const [prefs] = useBisPrefs()
  const inputs = useBisInputs(prefs)
  const excluded = useExcludedItems().keys
  const locked = useLockedItems().locks
  const { classes, deity, model, plus, statCaps, outside, ready } = inputs
  const bis = useBisSheet(inputs.rows, prefs, { classes: classes.classes, deity, model, state: plus, statCaps, outside, excluded, locked })
  const { sheet, worn, ranked, hasteRoom, listed, scaled, hasDump } = bis
  const byKey = useMemo(() => new Map<string, GearRow>(scaled.map((r) => [r.key, r])), [scaled])
  return useMemo(() => {
    const ask: UpgradeAsk = {
      cells: sheet.cells,
      wornIn: (cell) => worn.cells.get(cell)?.row,
      opts: { setup: ranked, model, classes: classes.classes, hasteRoom }
    }
    const kept = new Map<string, LootUpgrade | null>()
    const answer = (key: string): LootUpgrade | null => {
      const row = byKey.get(key)
      if (row === undefined || excluded.has(key) || !usableBy(row, classes.classes, deity) || listed?.(row) === false) return null
      const up = wornUpgrade(row, ask)
      return up === undefined ? null : { gain: up.gain, slot: planSlotLabel(up.cell), ...(up.worn === undefined ? {} : { worn: up.worn }) }
    }
    const of = (key: string): LootUpgrade | undefined => {
      if (!hasDump) return undefined
      let hit = kept.get(key)
      if (hit === undefined) {
        hit = answer(key)
        kept.set(key, hit)
      }
      return hit ?? undefined
    }
    return { of, hasDump, ready }
  }, [sheet, worn, ranked, model, classes.classes, hasteRoom, byKey, excluded, deity, listed, hasDump, ready])
}
