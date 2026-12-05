// quests/QuestEpicKeepFold.tsx - the epic keep list's one place to configure (owner, 2026-12-04: "yes,
// any epic, configurable, they can turn it off in the plans or settings or alerts or event log ...
// show all and they can remove what they don't want"; shared/quests/questEpicKeep.ts). A fold on the
// Quests Plan page, empty plan or not, folded by default and remembered like the page's other folds:
// the whole list's switch, then one sortable row per epic (keep it or not, its quest page, its class,
// how many of its items are kept), each opening to its items, A to Z, one tick each.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Checkbox, FormControlLabel, IconButton, Link, Switch, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { epicKeepItems, epicKeepRows, epicKeepSummary, epicKeepValue, withEpicItemKept, withEpicKept, type EpicKeepCol, type EpicKeepPrefs, type EpicKeepRow } from '@shared/quests/questEpicKeep'
import { DEFAULT_EPIC_KEEP_PREFS } from '@shared/quests/questEpicKeepPrefs'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS } from '@shared/tableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import type { QuestTabData } from './questData'
import { epicListOf } from './questEpicKeepData'
import { QuestFoldCard } from './QuestFoldCard'
import { setEpicKeepPrefs, useQuestViewPrefs } from './questViewPrefs'

// Catalog order until a column is clicked; a third click on a column returns to it.
const SORT: ColumnSortSpec<EpicKeepCol> = { keys: ['epic', 'classes', 'kept'], initial: null, natural: namesUpNumbersDown<EpicKeepCol>(['epic', 'classes']) }

/** One epic's items, A to Z, a tick each. */
function EpicItems({ row, prefs }: { row: EpicKeepRow; prefs: EpicKeepPrefs }): JSX.Element {
  const items = epicKeepItems(row.epic, prefs)
  return (
    <Box data-testid="quest-epic-keep-items" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', columnGap: 1.5, py: 0.5 }}>
      {items.map(({ item, on }) => (
        <FormControlLabel
          key={item.key}
          sx={{ m: 0, minWidth: 0, '& .MuiFormControlLabel-label': { fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }}
          control={<Checkbox size="small" sx={{ p: 0.4 }} checked={on && row.on} disabled={!row.on} onChange={(e) => setEpicKeepPrefs(withEpicItemKept(prefs, row.epic.page, item.key, e.target.checked))} />}
          label={item.count > 1 ? `${item.item} (x${String(item.count)})` : item.item}
          title={item.item}
        />
      ))}
    </Box>
  )
}

function EpicRow({ row, prefs, open, onToggle, onOpenQuest }: { row: EpicKeepRow; prefs: EpicKeepPrefs; open: boolean; onToggle: () => void; onOpenQuest: (page: string) => void }): JSX.Element {
  return (
    <>
      <TableRow data-testid="quest-epic-keep-row" data-page={row.epic.page} sx={{ '& > td': { borderBottom: open ? 0 : undefined } }}>
        <TableCell padding="checkbox">
          <Checkbox size="small" checked={row.on} onChange={(e) => setEpicKeepPrefs(withEpicKept(prefs, row.epic.page, e.target.checked))} slotProps={{ input: { 'aria-label': `Keep ${row.epic.name}` } }} />
        </TableCell>
        <TableCell>
          <Link component="button" variant="body2" onClick={() => onOpenQuest(row.epic.page)}>
            {row.epic.name}
          </Link>
        </TableCell>
        <TableCell sx={{ color: 'text.secondary' }}>{row.classes}</TableCell>
        <TableCell align="right">
          {row.on ? `${String(row.kept)} of ${String(row.epic.items.length)}` : 'off'}
          <IconButton size="small" onClick={onToggle} aria-expanded={open} aria-label={`${row.epic.name} items`} data-testid="quest-epic-keep-open" sx={{ ml: 0.5 }}>
            <ExpandMoreIcon fontSize="small" sx={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 120ms' }} />
          </IconButton>
        </TableCell>
      </TableRow>
      {open && (
        <TableRow>
          <TableCell colSpan={4} sx={{ pt: 0 }}>
            <EpicItems row={row} prefs={prefs} />
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

export function QuestEpicKeepFold({ data, onOpenQuest }: { data: QuestTabData; onOpenQuest: (page: string) => void }): JSX.Element | null {
  const prefs = useQuestViewPrefs().epicKeep
  const list = epicListOf(data)
  const sort = useColumnSort(TABLE_SORT_KEYS.questEpicKeep, SORT)
  const rows = useMemo(() => epicKeepRows(list, prefs), [list, prefs])
  const sorted = useMemo(() => sortByColumn(rows, sort.sort, epicKeepValue, (r) => r.epic.name), [rows, sort.sort])
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  if (list.length === 0) return null
  const changed = prefs.offEpics.length > 0 || prefs.offItems.length > 0
  const toggle = (page: string): void => setOpened((s) => (s.has(page) ? new Set([...s].filter((p) => p !== page)) : new Set([...s, page])))
  return (
    <Box sx={{ my: 1.25 }}>
      <QuestFoldCard panel="planEpics" title="Epic keep list" summary={epicKeepSummary(rows, prefs)} dense testId="quest-epic-keep" data={{ on: String(prefs.on) }}>
        <FormControlLabel
          control={<Switch size="small" checked={prefs.on} onChange={(e) => setEpicKeepPrefs({ ...prefs, on: e.target.checked })} data-testid="quest-epic-keep-switch" />}
          label="Warn before I sell or destroy an epic item"
        />
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mb: 0.5 }}>
          Even for epics not in your plan. Untick what you don&apos;t need. Sound and banner: the Quest item alerts in the Alerts tab.
        </Typography>
        {prefs.on && (
          <>
            <Table size="small" data-testid="quest-epic-keep-table">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" />
                  <SortHeadCell col="epic" state={sort} testid="quest-epic-keep-sort-epic">
                    Epic
                  </SortHeadCell>
                  <SortHeadCell col="classes" state={sort} testid="quest-epic-keep-sort-classes">
                    Class
                  </SortHeadCell>
                  <SortHeadCell col="kept" state={sort} align="right" testid="quest-epic-keep-sort-kept">
                    Items kept
                  </SortHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sorted.map((row) => (
                  <EpicRow key={row.epic.page} row={row} prefs={prefs} open={opened.has(row.epic.page)} onToggle={() => toggle(row.epic.page)} onOpenQuest={onOpenQuest} />
                ))}
              </TableBody>
            </Table>
            {changed && (
              <Button size="small" color="inherit" sx={{ mt: 0.5 }} onClick={() => setEpicKeepPrefs({ ...DEFAULT_EPIC_KEEP_PREFS, on: prefs.on })} data-testid="quest-epic-keep-reset">
                Keep every epic again
              </Button>
            )}
          </>
        )}
      </QuestFoldCard>
    </Box>
  )
}
