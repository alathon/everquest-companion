// planner/sourceText.ts — WHERE AN ITEM COMES FROM, in words, for the gear screens: the one line the Best in slot
// hovers end on (`sourceText`) and the full list the Gear tab's Source cell opens (`sourceGroups`; owner, 2026-12-12:
// "on however should show what drops or which tradeskill or which quest"). One wording for both. Pure, and nothing here
// runs per row: both are called by an open hover.

import type { ItemMarks } from '../itemKnowledge'
import type { ItemSource } from '../itemSources'
import { ITEM_SOURCE_TITLE } from '../quests/questItemTags'
import type { QuestItemSourceKind } from '../quests/types'
import type { GearRow } from './gear'

/** One dropper: `Lower Guk · the froglok king (lvl 47)`, the parts nobody stated left out. */
export function dropText(zone: string, mob: string | undefined, level: string | undefined): string {
  const who = mob ? `${mob}${level ? ` (lvl ${level})` : ''}` : ''
  return [zone, who].filter((part) => part !== '').join(' · ')
}

const PLAYER_CRAFTED = 'Player crafted'
export const SOURCE_NOT_STATED = 'Source not stated'

/** Where it comes from, in one line: the first zone and mob, with the mob's level; else the quest that rewards it; else how it is made. */
export function sourceText(row: Pick<GearRow, 'dropZones' | 'dropMobs' | 'dropLevels' | 'playerCrafted' | 'rewardedBy'>): string {
  const zone = row.dropZones?.find((z) => z !== '')
  const i = zone === undefined ? -1 : (row.dropZones ?? []).indexOf(zone)
  if (zone !== undefined) return dropText(zone, row.dropMobs?.[i], row.dropLevels?.[i])
  const quest = row.rewardedBy?.[0]
  if (quest !== undefined) return `${ITEM_SOURCE_TITLE.questReward} ${quest}`
  return row.playerCrafted ? PLAYER_CRAFTED : SOURCE_NOT_STATED
}

/** How many sources of one kind the list names before "and N more". */
export const SOURCES_SHOWN = 8

export interface SourceGroup {
  kind: QuestItemSourceKind
  /** `Dropped by`, `Quest reward from`, `Crafted`, `Sold by` */
  title: string
  lines: string[]
  /** `and 12 more`, absent when every source is listed */
  more?: string
}

/**
 * Every source the data states, grouped: the mobs that drop it (`sources`, both wiki witnesses merged), the quests that
 * reward it, the tradeskills that make it and the merchants that sell it (`marks`, absent until they are read). An
 * epic's quests come first, as the Source word does. Empty when nothing states one.
 */
export function sourceGroups(
  row: Pick<GearRow, 'source' | 'playerCrafted' | 'rewardedBy'>,
  sources: readonly ItemSource[],
  marks: Pick<ItemMarks, 'madeBy' | 'soldBy'> | undefined
): SourceGroup[] {
  const group = (kind: QuestItemSourceKind, all: readonly string[]): SourceGroup[] => {
    const lines = [...new Set(all)]
    if (lines.length === 0) return []
    const rest = lines.length - SOURCES_SHOWN
    return [{ kind, title: ITEM_SOURCE_TITLE[kind], lines: lines.slice(0, SOURCES_SHOWN), ...(rest > 0 ? { more: `and ${String(rest)} more` } : {}) }]
  }
  const drops = group('dropped', sources.map((s) => dropText(s.zones.join(', '), s.mob, s.levelText)))
  const quests = group('questReward', row.rewardedBy ?? [])
  const crafted = group('crafted', marks?.madeBy ?? (row.playerCrafted ? [PLAYER_CRAFTED] : []))
  const sold = group('purchased', (marks?.soldBy ?? []).map((s) => (s.zone === undefined ? s.vendor : `${s.vendor} (${s.zone})`)))
  return row.source === 'EPIC' ? [...quests, ...drops, ...crafted, ...sold] : [...drops, ...quests, ...crafted, ...sold]
}
