// factions/FactionKillsSection.tsx — the Kills way to raise an opened faction: the mobs whose kill raises it,
// folded into families (owner, 2026-12-04: "group things like 'Kobolds' and if they want to they can expand
// that further into which specific ones but who wants to see 89-200 mobs at once and get overwhelmed?").
//
// One row per family (shared/factionKills.ts `groupKills`, keyed by the mob pages' race): its best gain, the
// level range, how many mobs, the zones, and what else the family moves, a loss on a faction you care about in
// the warning colour. A click opens the family's mobs (FactionKillMobs.tsx). Best first until a header is
// clicked (costing nothing you care about, then gain, then level: the Quests tab fold's order); the best 10
// families, then "Show all N". "No loss I care about" filters these too; "Around my level" (off by default)
// keeps the mobs within 5 levels of the level the log last stated.

import { type JSX, useMemo, useState } from 'react'
import { Box, FormControlLabel, Switch, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import { factionKillRows, groupKills, killGroupSortValue, sidesShown, type KillGroup, type KillGroupColumn } from '@shared/factionKills'
import { sortByColumn, TABLE_SORT_KEYS, type SortDir } from '@shared/tableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import FactionKillMobs, { levelText } from './FactionKillMobs'
import { ShowAllButton, type WorkPanelLinks } from './FactionWorkPanel'
import { killsOf, type RaiseContext } from './useFactionKills'

/** How many families the table shows before "Show all N" (owner, 2026-12-04: the best 10). */
export const GROUP_CAP = 10
const COLUMNS = 6

const NATURAL_UP: ReadonlySet<KillGroupColumn> = new Set(['group', 'level', 'zones', 'sides'])
const GROUP_SORT: ColumnSortSpec<KillGroupColumn> = {
  keys: ['gain', 'group', 'mobs', 'level', 'zones', 'sides'],
  initial: null,
  natural: (k): SortDir => (NATURAL_UP.has(k) ? 'asc' : 'desc')
}

const CELL = { py: 0.25, px: 0.75, fontSize: 13, verticalAlign: 'top' } as const

/** The family's side effects: each faction you care about it lowers, with how many of its mobs do, then the rest. */
function GroupSides({ g }: { g: KillGroup }): JSX.Element {
  const { shown, rest } = sidesShown(g.sides, 1)
  if (shown.length === 0) return <Box component="span" sx={{ color: 'text.disabled' }}>none</Box>
  const of = (n: number): string => (g.kills.length === 1 ? '' : ` (${String(n)} of ${String(g.kills.length)})`)
  return (
    <>
      {shown.map((s, i) => (
        <Box component="span" key={`${s.tone}:${s.faction}`}>
          {i > 0 && ', '}
          <Box
            component="span"
            data-testid={s.tone === 'loss' ? 'factions-kill-group-loss' : undefined}
            title={s.tone === 'loss' ? 'lowers a faction you care about' : s.tone === 'gain' ? 'also raised' : 'a loss that costs you nothing (ignored, not in your dump, or at the bottom)'}
            sx={{ whiteSpace: 'nowrap', color: s.tone === 'loss' ? 'warning.main' : s.tone === 'gain' ? 'success.main' : 'text.disabled' }}
          >
            {s.tone === 'gain' ? '+' : '−'}
            {s.faction}
            {of(s.mobs)}
          </Box>
        </Box>
      ))}
      {rest.length > 0 && (
        <Box component="span" title={rest.map((s) => `${s.tone === 'gain' ? '+' : '−'}${s.faction}${of(s.mobs)}`).join(', ')} sx={{ color: 'text.disabled', cursor: 'help' }}>
          {`, +${String(rest.length)} more`}
        </Box>
      )}
    </>
  )
}

/** A family's zones: the first (where its best kill is), the rest counted, every one on the hover. */
function ZonesCell({ zones }: { zones: readonly string[] }): JSX.Element {
  const rest = zones.length - 1
  return (
    <Box component="span" title={rest > 0 ? zones.join(', ') : undefined} sx={{ whiteSpace: 'nowrap' }}>
      {zones[0] ?? ''}
      {rest > 0 && <Box component="span" sx={{ color: 'text.disabled' }}>{` +${String(rest)}`}</Box>}
    </Box>
  )
}

function GroupRow({ g, open, onToggle, links }: { g: KillGroup; open: boolean; onToggle: () => void; links: WorkPanelLinks }): JSX.Element {
  const Chevron = open ? KeyboardArrowUpIcon : KeyboardArrowDownIcon
  return (
    <>
      <TableRow
        hover
        data-testid="factions-kill-group"
        data-group={g.key}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          onToggle()
        }}
        sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 'none' : undefined } }}
      >
        <TableCell sx={{ ...CELL, color: g.clean ? 'success.main' : 'text.secondary', fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'right' }}>{g.gain}</TableCell>
        <TableCell sx={{ ...CELL, whiteSpace: 'nowrap' }}>
          <Chevron sx={{ fontSize: 16, verticalAlign: 'text-bottom', mr: 0.5, opacity: open ? 1 : 0.5 }} />
          <Box component="span" title={g.byRace ? undefined : 'no race on its wiki page: a family of one'}>
            {g.label}
          </Box>
        </TableCell>
        <TableCell sx={{ ...CELL, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{g.kills.length}</TableCell>
        <TableCell sx={{ ...CELL, whiteSpace: 'nowrap', color: 'text.secondary' }}>{levelText(g.lo, g.hi)}</TableCell>
        <TableCell sx={{ ...CELL, color: 'text.secondary' }}>
          <ZonesCell zones={g.zones} />
        </TableCell>
        <TableCell sx={{ ...CELL, fontSize: 12 }}>
          <GroupSides g={g} />
        </TableCell>
      </TableRow>
      {open && (
        <TableRow>
          <TableCell colSpan={COLUMNS} sx={{ p: 0 }}>
            <FactionKillMobs kills={g.kills} links={links} />
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

/** The "Around my level" switch, greyed with the reason while the log has stated no level. */
function AroundSwitch({ ctx }: { ctx: RaiseContext }): JSX.Element {
  const lvl = ctx.level
  const range = ctx.filters.around
  const label = range === null ? 'Around my level' : `Around my level (${String(range.lo)}-${String(range.hi)})`
  return (
    <Box component="span" title={lvl === null ? 'No level yet: the log has not stated one (a ding, or /who on yourself)' : `Only mobs within 5 levels of ${String(lvl)}; a mob whose page states no level stays`}>
      <FormControlLabel
        data-testid="factions-kills-around"
        control={<Switch size="small" checked={ctx.aroundOn && lvl !== null} disabled={lvl === null} onChange={(_e, on) => ctx.onAround(on)} />}
        label={<Typography variant="caption">{label}</Typography>}
        onClick={(e) => e.stopPropagation()}
        sx={{ ml: 0, mr: 0 }}
      />
    </Box>
  )
}

/** Why the list is empty: nothing on record, or the filters took everything. */
function emptyWords(total: number, ctx: RaiseContext): string {
  if (total === 0) return 'No in-era mob page says a kill raises it.'
  if (ctx.filters.around !== null) return ctx.filters.clean ? 'No kill around your level that costs nothing you care about.' : 'No kill around your level.'
  return 'Every kill here costs a faction you care about.'
}

/** The families table for one faction, or what stands in for it. */
export default function FactionKillsSection({ faction, ctx, links }: { faction: string; ctx: RaiseContext; links: WorkPanelLinks }): JSX.Element {
  const state = useColumnSort(TABLE_SORT_KEYS.factionKills, GROUP_SORT)
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const raw = killsOf(ctx.index, faction)
  const groups = useMemo(() => groupKills(factionKillRows(raw, ctx.care, ctx.filters), ctx.raceOf), [raw, ctx.care, ctx.filters, ctx.raceOf])
  const sorted = useMemo(() => sortByColumn(groups, state.sort, killGroupSortValue, (g) => g.label), [groups, state.sort])
  const toggle = (key: string): void =>
    setOpen((cur) => {
      const next = new Set(cur)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const head = { py: 0.25, px: 0.75, fontSize: 12, whiteSpace: 'nowrap' } as const
  if (ctx.index === null) {
    return <Typography variant="caption" sx={{ color: 'text.secondary' }}>Reading the mob pages…</Typography>
  }
  return (
    <Box data-testid="factions-kills">
      <AroundSwitch ctx={ctx} />
      {groups.length === 0 ? (
        <Typography variant="caption" data-testid="factions-kills-empty" sx={{ color: 'text.secondary', display: 'block', py: 0.5 }}>
          {emptyWords(raw.length, ctx)}
        </Typography>
      ) : (
        <>
          <Table size="small" sx={{ width: 'auto', minWidth: '70%' }} data-testid="factions-kills-table">
            <TableHead>
              <TableRow>
                <SortHeadCell col="gain" state={state} align="right" sx={head}>Best gain</SortHeadCell>
                <SortHeadCell col="group" state={state} sx={head}>Family</SortHeadCell>
                <SortHeadCell col="mobs" state={state} align="right" sx={head}>Mobs</SortHeadCell>
                <SortHeadCell col="level" state={state} sx={head}>Level</SortHeadCell>
                <SortHeadCell col="zones" state={state} sx={head}>Zones</SortHeadCell>
                <SortHeadCell col="sides" state={state} sx={head}>Side effects</SortHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(all ? sorted : sorted.slice(0, GROUP_CAP)).map((g) => (
                <GroupRow key={g.key} g={g} open={open.has(g.key)} onToggle={() => toggle(g.key)} links={links} />
              ))}
            </TableBody>
          </Table>
          <ShowAllButton all={all} total={groups.length} cap={GROUP_CAP} noun="families" onToggle={() => setAll((v) => !v)} testId="factions-kills-all" />
        </>
      )}
    </Box>
  )
}
