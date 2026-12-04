// shared/quests/questBrowseSort.ts — the Quests list's sortable headers and its reward line.
//
// SORT (owner, 2026-12-03: "all tabular grids need columns to be sortable always"): the list starts in
// `browseQuests`' own order (pins, then the search's rank, then name); a header sorts the WHOLE
// filtered list before the page cut (40 rows). Pinned quests stay on top under any sort: a pin means
// "keep it at the top of the list". Level "?" sorts last both ways; Plan puts quests in the plan first.
//
// REWARDS (owner, 2026-12-03: the Monk Epic Quest's Celestial Fists was cut from the row): the row names
// every reward up to three; past three, the first and the LAST (the goal of a multi-stage quest)
// with "+N more" between them, whose hover lists the rest.

import { sortByColumn, type ColumnSort, type SortDir, type SortValue } from '../tableSort'
import { questClassesLabel, type QuestBrowseRow } from './questBrowse'

export type QuestSortKey = 'quest' | 'start' | 'level' | 'classes' | 'plan'

export const QUEST_SORT_KEYS: readonly QuestSortKey[] = ['quest', 'start', 'level', 'classes', 'plan']

/** Names and levels open low-to-high (a player looks for quests at their level); Plan opens on the planned. */
export function questSortNatural(key: QuestSortKey): SortDir {
  return key === 'plan' ? 'desc' : 'asc'
}

/** What a column shows, as it sorts. */
export function questSortValue(row: QuestBrowseRow, key: QuestSortKey, planned: ReadonlySet<string>): SortValue {
  const q = row.quest
  if (key === 'quest') return q.name
  if (key === 'start') return q.startZone === undefined ? null : `${q.startZone} ${q.giver ?? ''}`
  if (key === 'level') return q.minLevel ?? null
  if (key === 'classes') return questClassesLabel(q.classes)
  return planned.has(q.page) ? 1 : 0
}

/** The rows in the header's order, pins first; `null` keeps `browseQuests`' order. */
export function sortQuestRows(rows: readonly QuestBrowseRow[], sort: ColumnSort<QuestSortKey> | null, planned: ReadonlySet<string>): readonly QuestBrowseRow[] {
  if (sort === null) return rows
  const sorted = sortByColumn(rows, sort, (r, k) => questSortValue(r, k, planned), (r) => r.quest.name)
  const pinned: QuestBrowseRow[] = []
  const rest: QuestBrowseRow[] = []
  for (const r of sorted) (r.pinned ? pinned : rest).push(r)
  return [...pinned, ...rest]
}

/** Up to this many rewards are all named; past it, the first and the last with "+N more" between. */
export const REWARDS_SHOWN = 3

export interface QuestRewardLine {
  /** named on the row before "+N more" (all of them when nothing is held back) */
  first: string[]
  /** the rewards "+N more" stands for (its hover lists them); empty when every reward is named */
  more: string[]
  /** named after "+N more": the final reward, always visible */
  last?: string
}

export function questRewardLine(rewards: readonly { name: string }[] | undefined): QuestRewardLine {
  const names = (rewards ?? []).map((r) => r.name)
  if (names.length <= REWARDS_SHOWN) return { first: names, more: [] }
  return { first: names.slice(0, 1), more: names.slice(1, -1), last: names[names.length - 1] }
}

/** The reward line as plain words (the hover and the tests): "A, +5 more, Z". */
export function questRewardWords(line: QuestRewardLine): string {
  const parts = [...line.first, ...(line.more.length > 0 ? [`+${String(line.more.length)} more`] : []), ...(line.last === undefined ? [] : [line.last])]
  return parts.join(', ')
}
