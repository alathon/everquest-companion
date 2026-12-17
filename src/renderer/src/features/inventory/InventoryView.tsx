// inventory/InventoryView.tsx — THE INVENTORY TAB (fork #34, manlaan 2026-12-15: "something like the loot
// window, but listing only items in your inventory and/or bank ... to help identify things to keep/destroy";
// the owner, 2026-12-16: "list the items, if it's in bank bag, dragon horde, tradeskill, equipment, or inventory
// bags"; requirements/inventory.md). What the newest export lists, what each item is for, and the player's own
// keep and junk marks. heldItems.ts has the rules; this file draws.
//
// Every filter is a button with its count. The place and use buttons and the search are the session's
// (`useFilterState`: Back and a tab switch find them as left, Clear filters empties them); the columns and the
// sort outlive a restart.

import { type JSX, type MouseEvent, useCallback, useDeferredValue, useMemo, useRef } from 'react'
import { Box, TableCell, Typography } from '@mui/material'
import { ITEM_USES, ITEM_USE_LABEL } from '@shared/itemUse'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS } from '@shared/tableSort'
import type { NavBack } from '../../appRouting'
import { AreaTitle } from '../../components/AreaTitle'
import OutputKindLine from '../../components/OutputKindLine'
import { ClearFilters } from '../../lib/ClearFilters'
import { GameCommand } from '../../lib/GameCommand'
import { OriginBack } from '../../lib/OriginBack'
import { SearchField } from '../../lib/SearchField'
import { TagChip } from '../../lib/TagChip'
import { useFilterState, useHistoryScroll } from '../../lib/useViewHistory'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { useRawPref } from '../combat/useCombatPrefs'
import GearPicker from '../gear/GearPickers'
import { toggleInOrder } from '../gear/gearPrefs'
import { epicChipLabel } from '../loot/KnowledgeBadge'
import { CARRY_NAME_EXTRA, CarryNameCell, CarryTable, type CarryColumn } from './CarryTable'
import { CountChips, type CountChip } from './CountChips'
import {
  cellText,
  cellTitle,
  DEFAULT_HELD_COLUMNS,
  filterHeld,
  HELD_COLUMN_LABEL,
  HELD_COLUMNS,
  heldSortValue,
  placeName,
  readHeldColumns,
  SOCKET_LANE,
  type HeldCol,
  type HeldColumn,
  type HeldView,
  type JudgedItem,
  type UseFilter
} from './heldItems'
import { ItemUseTags, tagPieces } from './ItemUseTags'
import type { HeldMark, KeepMarks } from './keepMarks'
import { useHeldItems } from './useHeldItems'

/** Which columns the table draws: a display choice, kept across restarts. */
const COLUMNS_KEY = 'eq.inventory.columns'

/** The export's order until a header is pressed, and again on its third press. */
const SORT: ColumnSortSpec<HeldCol> = {
  keys: ['name', ...HELD_COLUMNS, 'mark'],
  initial: null,
  natural: namesUpNumbersDown<HeldCol>(['name', 'use', 'where', 'spot', 'slot', 'stats', 'era', 'drops', 'flags', 'mark'])
}

const RIGHT: ReadonlySet<HeldCol> = new Set(['count', 'ac'])
const MAX_PX: Partial<Record<HeldCol, number>> = { name: 380, use: 380, spot: 240, stats: 420, drops: 300, flags: 300 }

const EXPORT_WHY = 'This list is your last export. What you looted, sold or moved since is not in it.'

/** A plain column: its words, cut short with the whole of them on hover. */
function textColumn(id: HeldColumn): CarryColumn<JudgedItem, HeldCol> {
  return {
    id,
    label: HELD_COLUMN_LABEL[id],
    kind: RIGHT.has(id) ? 'number' : 'text',
    sortable: true,
    size: 13,
    max: MAX_PX[id],
    ...(RIGHT.has(id) ? { align: 'right' as const } : {}),
    cell: (it) => cellText(it, id),
    draw: (it) => (
      <TableCell align={RIGHT.has(id) ? 'right' : undefined} title={cellTitle(it, id)} sx={{ fontSize: 13, ...(id === 'count' ? {} : { color: 'text.secondary' }) }}>
        {cellText(it, id)}
      </TableCell>
    )
  }
}

const NAME_COLUMN: CarryColumn<JudgedItem, HeldCol> = {
  id: 'name',
  label: HELD_COLUMN_LABEL.name,
  kind: 'name',
  sortable: true,
  max: MAX_PX.name,
  extra: CARRY_NAME_EXTRA,
  cell: (it) => it.name,
  draw: (it) => <CarryNameCell shown={it.name} item={it.item} />
}

const USE_COLUMN: CarryColumn<JudgedItem, HeldCol> = {
  id: 'use',
  label: HELD_COLUMN_LABEL.use,
  kind: 'chip',
  sortable: true,
  max: MAX_PX.use,
  cell: (it) => tagPieces(it, (i) => epicChipLabel(i.epics)),
  draw: (it) => (
    <TableCell data-testid="inventory-use">
      <ItemUseTags it={it} />
    </TableCell>
  )
}

const MARKS: readonly { mark: HeldMark; label: string; color: 'success' | 'error'; on: string; off: string }[] = [
  { mark: 'keep', label: 'Keep', color: 'success', on: 'Marked keep. Press to take the mark off.', off: 'Mark it to keep. Only a note: the app never touches the item.' },
  { mark: 'junk', label: 'Junk', color: 'error', on: 'Marked junk. Press to take the mark off.', off: 'Mark it as junk. Only a note: the app never sells or destroys it.' }
]

/** Keep and Junk on one row. A socket's content has none: it goes with the item it is in. */
function MarkButtons({ it, keep }: { it: JudgedItem; keep: KeepMarks }): JSX.Element | null {
  if (it.lane === SOCKET_LANE) return null
  return (
    <>
      {MARKS.map((m) => {
        const on = it.mark === m.mark
        return (
          <TagChip
            key={m.mark}
            label={m.label}
            color={on ? m.color : 'default'}
            variant={on ? 'filled' : 'outlined'}
            disabled={keep.blocked !== null}
            aria-pressed={on}
            title={on ? m.on : m.off}
            data-testid={`inventory-mark-${m.mark}`}
            onClick={(e: MouseEvent) => {
              e.stopPropagation()
              keep.press(it.item, m.mark)
            }}
            sx={{ mr: 0.5 }}
          />
        )
      })}
    </>
  )
}

/** The table's columns for the picker's choice: the name, the chosen ones, then the marks. */
function useColumns(chosen: readonly HeldColumn[], keep: KeepMarks): readonly CarryColumn<JudgedItem, HeldCol>[] {
  return useMemo(
    () => [
      NAME_COLUMN,
      ...chosen.map((c) => (c === 'use' ? USE_COLUMN : textColumn(c))),
      {
        id: 'mark' as const,
        label: HELD_COLUMN_LABEL.mark,
        kind: 'control' as const,
        sortable: true,
        extra: 100,
        draw: (it: JudgedItem) => (
          <TableCell>
            <MarkButtons it={it} keep={keep} />
          </TableCell>
        )
      }
    ],
    [chosen, keep]
  )
}

/** No export yet: the one thing to type. */
function NoExport(): JSX.Element {
  return (
    <Typography variant="body2" data-testid="inventory-none" sx={{ color: 'text.secondary' }}>
      Type <GameCommand cmd="/outputfile inventory" /> in EverQuest and everything you hold is listed here. Open your bank, Dragon&apos;s Hoard and tradeskill depot first: the game
      leaves out what is closed.
    </Typography>
  )
}

const USE_TITLE: Partial<Record<UseFilter, string>> = {
  none: 'Its wiki page gives it no quest, recipe, effect or slot',
  nopage: 'The wiki pages this app has do not include it',
  keep: 'Items you marked Keep',
  junk: 'Items you marked Junk. The app never sells or destroys anything'
}

function useChips(view: HeldView, judged: boolean): { places: CountChip[]; uses: CountChip[] } {
  return useMemo(() => {
    const counted = (u: UseFilter): number | null => (judged || u === 'keep' || u === 'junk' ? (view.uses.get(u) ?? 0) : null)
    const chip = (u: UseFilter, label: string): CountChip => ({ id: u, label, count: counted(u), title: USE_TITLE[u] })
    return {
      places: view.places.map((p) => ({ id: p.id, label: placeName(p.id), count: p.count })),
      uses: [...ITEM_USES.map((u) => chip(u, ITEM_USE_LABEL[u])), chip('keep', 'Marked keep'), chip('junk', 'Marked junk')]
    }
  }, [view, judged])
}

export default function InventoryView({ nav, onOpenLoot }: { nav: NavBack; onOpenLoot: (item: string) => void }): JSX.Element {
  const { items, ready, exported, judged, keep } = useHeldItems()
  const [query, setQuery] = useFilterState('inventory', 'query', '')
  const [place, setPlace] = useFilterState<string | null>('inventory', 'place', null)
  const [use, setUse] = useFilterState<UseFilter | null>('inventory', 'use', null)
  const [stored, setStored] = useRawPref(COLUMNS_KEY)
  const chosen = useMemo(() => readHeldColumns(stored), [stored])
  const sort = useColumnSort(TABLE_SORT_KEYS.inventory, SORT)
  const scrollRef = useRef<HTMLDivElement>(null)
  const typed = useDeferredValue(query)

  // A place this export has no rows for (the hoard was closed this time) lists everywhere instead of nothing.
  const here = place !== null && items.some((it) => it.lane === place) ? place : null
  const view = useMemo(() => filterHeld(items, { query: typed, place: here, use }), [items, typed, here, use])
  const rows = useMemo(() => sortByColumn(view.shown, sort.sort, heldSortValue, (it) => it.name), [view, sort.sort])
  const columns = useColumns(chosen ?? DEFAULT_HELD_COLUMNS, keep)
  const chips = useChips(view, judged)
  useHistoryScroll('inventory', 'scroll', scrollRef, rows.length > 0)
  const open = useCallback((it: JudgedItem) => onOpenLoot(it.item), [onOpenLoot])

  return (
    <Box data-testid="inventory-view" sx={{ display: 'flex', flexDirection: 'column', gap: 1, height: '100%', minHeight: 0, p: 0.5 }}>
      <AreaTitle title="Inventory" caption="Everything you hold and what each item is for." start={<OriginBack nav={nav} testId="inventory-back" />} />
      {exported && <OutputKindLine kind="inventory" why={EXPORT_WHY} testId="inventory-outputfile" />}
      {ready && !exported && <NoExport />}
      {exported && (
        <>
          {/* One row each, so a count that grows or a Clear filters that appears moves no button. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, flexShrink: 0 }}>
            <SearchField
              query={query}
              onChange={setQuery}
              placeholder="Search item, quest or mob"
              ariaLabel="Search item, quest or mob"
              testid="inventory-search"
              clearTestid="inventory-search-clear"
              clearLabel="Clear the search"
              sx={{ width: 300 }}
            />
            <ClearFilters view="inventory" />
            <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
              <GearPicker
                label="Columns"
                testId="inventory-columns"
                hint="Which columns the table draws. Every one of them sorts."
                options={HELD_COLUMNS}
                optionLabel={(c) => HELD_COLUMN_LABEL[c]}
                chosen={chosen}
                fallback={DEFAULT_HELD_COLUMNS}
                resetLabel="Back to Used for, Where and Count"
                toggle={(base, c) => toggleInOrder(HELD_COLUMNS, base, c)}
                onChange={(next) => setStored(next === null ? null : JSON.stringify(next))}
              />
              <Typography variant="caption" data-testid="inventory-count" sx={{ color: 'text.secondary' }}>
                {rows.length} of {items.length}
              </Typography>
            </Box>
          </Box>
          <CountChips label="Where it is" chips={chips.places} value={here} onPick={setPlace} testId="inventory-place" all={{ label: 'Everywhere', count: view.everywhere }} />
          <CountChips label="What it is for" chips={chips.uses} value={use} onPick={(id) => setUse(id as UseFilter | null)} testId="inventory-use-chip" />
          <CarryTable
            testId="inventory"
            rows={rows}
            columns={columns}
            flex="name"
            sort={sort}
            rowKey={(it) => it.id}
            lane={(it) => it.lane}
            scrollRef={scrollRef}
            onOpen={open}
            dim={(it) => it.mark === 'junk'}
          />
        </>
      )}
    </Box>
  )
}
