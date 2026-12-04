// shared/quests/questBrowseSort.ts — the Quests list's sortable headers.
//
// SORT (owner, 2026-12-03: "all tabular grids need columns to be sortable always"): the list starts in
// `browseQuests`' own order (pins, then the search's rank, then name); a header sorts the WHOLE
// filtered list before the page cut (40 rows). Pinned quests stay on top under any sort: a pin means
// "keep it at the top of the list". Level "?" sorts last both ways; Plan puts quests in the plan first.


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
