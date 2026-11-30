// leveling/guide/GuideHeatmap.tsx — zones down the side, level ranges across, each range's winner
// filled solid with a star and a glow, and the zones that win any range named in gold (owner,
// 2026-11-28: the winner must stand out "more drastic"). A click on a range's head or a cell picks
// the range the ranked list below shows. With "Show 2nd and 3rd best" on, each range's runners-up
// get a silver 2 or bronze 3 (owner, 2026-11-29). A click on a cell or a zone name also lights the
// whole row for 5 seconds (owner, 2026-11-29: "so i can easily see easier which zone maps to that
// level 50?"; `useRowFlash`). Under Either every filled cell carries an S or G badge, the side its
// number is (solo and group are never pooled, owner 2026-11-29); the hover gives both sides, and
// under Best visit or Typical what the number rests on (the visit's date, or the visits averaged).

import { useMemo, type JSX, type KeyboardEvent } from 'react'
import { Box, ButtonBase, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, type SxProps, type Theme } from '@mui/material'
import {
  atCapColumn,
  formatGuideHours,
  formatGuideRate,
  guideUnit,
  placeOf,
  type GuideCell,
  type GuidePick,
  type GuideTable,
  type GuideView
} from '@shared/levelingGuide'
import { bestFill, bestGlow, cellShade, INK_ON_FILL, MODE_BADGE, PLACE_COLOR } from './guideColors'
import GuideZoneHead, { CELL_GAP, LIT_Z, rowFlashLayer, ZONE_SX } from './GuideZoneHead'
import { useRowFlash } from './useRowFlash'
import type { WishDrop } from '@shared/levelingGuideZones'
import type { VisitNote } from '@shared/levelingGuideRate'
import { formatDate } from '../../../lib/formatDate'

/** The at-cap column reads "At 50", "At 55" from Rulers of Kunark: the cap follows the date. */
export const colLabel = (col: string): string => (col === atCapColumn() ? `At ${col}` : col)


interface HeatProps {
  table: GuideTable
  view: GuideView
  /** the Solo / Group / All pick: the shading's hue, every view */
  pick: GuidePick
  sel: string | null
  onSelect: (col: string) => void
  /** versions merged: no difficulty tags */
  merged: boolean
  wishesFor: (zone: string) => readonly WishDrop[]
  onHide: (zone: string) => void
  /** the 2nd and 3rd best are marked: the legend says so */
  alternates: boolean
}

const PLACE_WORD: Record<number, string> = { 1: 'Best', 2: '2nd best', 3: '3rd best' }

const SIDE_WORD = { S: 'solo', G: 'group' } as const

/** What a Best visit or Typical number rests on, in words; '' for Every visit. */
export function noteWords(n: VisitNote | null | undefined): string {
  if (!n) return ''
  if (n.pooled === true) return `no single visit was long enough, so every visit (${String(n.used)}) pooled`
  if (n.mode === 'best') return `best visit${n.start === null ? '' : ` ${formatDate(n.start, { month: 'short', day: 'numeric' })}`}, of ${String(n.of)}`
  return `typical of ${String(n.used)} ${n.used === 1 ? 'visit' : 'visits'}${n.dropped > 0 ? `, ${String(n.dropped)} left out as unusual` : ''}`
}

function cellTitle(c: GuideCell, view: GuideView, place: number | null): string {
  const unit = guideUnit(view)
  const amount = (a: number): string =>
    view === 'levels' ? `${a.toFixed(2)} lv` : view === 'potential' ? `${String(a)} Major Potential` : `${Math.round(a).toLocaleString('en-US')} pp`
  const sideLine = (label: string, r: number | null, s: GuideCell['solo']): string =>
    r === null
      ? `${label}: none ranks`
      : `${label}: ${formatGuideRate(view, r)} ${unit}, ${amount(s.amount)} in ${formatGuideHours(s.hours)}${s.note ? ` (${noteWords(s.note)})` : ''}`
  const head = c.side === null ? '' : ` ${SIDE_WORD[c.side]}`
  const lines = [`${c.zone} - ${colLabel(c.col)}`, `${formatGuideRate(view, c.rate)} ${unit}${head} over ${formatGuideHours(c.hours)}`]
  if (place !== null) lines.splice(1, 0, `${PLACE_WORD[place] ?? ''} in this range`)
  if (c.note) lines.push(`Rests on: ${noteWords(c.note)}`)
  if (c.unsplit > 0) lines.push(`${String(c.amount)} Major Potential, no solo/group split yet`)
  else lines.push(sideLine('Solo', c.soloRate, c.solo), sideLine('Group', c.groupRate, c.group))
  return lines.join('\n')
}

const BASE_CELL_SX = {
  border: 0,
  borderRadius: 1,
  minWidth: 64,
  height: 34,
  textAlign: 'center',
  cursor: 'pointer',
  position: 'relative',
  fontVariantNumeric: 'tabular-nums',
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 }
} as const

/** The row light a cell carries: lit or not, and whether it is the row's last cell. */
interface Lit {
  lit: boolean
  last: boolean
}

/** The lit row's layer and lift over a cell's own look (`rowFlashLayer`). */
function litSx(row: Lit) {
  return { ...(row.lit ? { zIndex: LIT_Z } : {}), '&::after': rowFlashLayer(row.lit, row.last ? 'last' : null) }
}

function cellSx(place: number | null, pick: GuidePick, share: number, row: Lit): SxProps<Theme> {
  if (place === 1) {
    return { ...BASE_CELL_SX, bgcolor: bestFill(pick), color: INK_ON_FILL, fontWeight: 800, fontSize: 14.5, boxShadow: bestGlow(pick), zIndex: 2, ...litSx(row) }
  }
  const plain = {
    ...BASE_CELL_SX,
    bgcolor: cellShade(pick, share),
    color: share > 0.7 ? 'text.primary' : 'text.secondary',
    fontWeight: 600,
    fontSize: 12.5,
    ...litSx(row)
  }
  // a runner-up: an inset ring (inside the cell, so nothing spills into the gaps) in silver or bronze
  return place === 2 || place === 3 ? { ...plain, color: 'text.primary', boxShadow: `inset 0 0 0 2px ${PLACE_COLOR[place]}` } : plain
}

function PlaceBadge({ place }: { place: 2 | 3 }): JSX.Element {
  return (
    <Box
      component="span"
      aria-label={PLACE_WORD[place]}
      data-testid={`guide-place-${String(place)}`}
      sx={{
        display: 'inline-block',
        mr: 0.5,
        minWidth: 14,
        px: '2px',
        borderRadius: '7px',
        fontSize: 10,
        fontWeight: 800,
        lineHeight: '14px',
        verticalAlign: 'middle',
        bgcolor: PLACE_COLOR[place],
        color: INK_ON_FILL
      }}
    >
      {place}
    </Box>
  )
}

interface CellProps {
  cell: GuideCell | undefined
  best: GuideCell | undefined
  /** 1 the best, 2 and 3 the runners-up (only with alternates on), else null */
  place: number | null
  view: GuideView
  pick: GuidePick
  onSelect: (col: string) => void
  /** this cell's row is lit (`useRowFlash`) */
  lit: boolean
  /** the row's last cell: its layer closes the band on the right */
  last: boolean
  onFlash: () => void
}

function HeatCell({ cell, best, place, view, pick, onSelect, lit, last, onFlash }: CellProps): JSX.Element {
  if (cell === undefined) {
    // the empty cell's faint fill was the divider at opacity .35; written as a colour so the row's
    // light on it is not dimmed with it (dark theme divider: white at .12; .12 x .35 = .042)
    return (
      <TableCell
        onClick={onFlash}
        sx={{ border: 0, bgcolor: 'rgba(255,255,255,.042)', borderRadius: 1, position: 'relative', ...litSx({ lit, last }) }}
      />
    )
  }
  const isBest = place === 1
  const pickCol = (): void => {
    onSelect(cell.col)
    onFlash()
  }
  return (
    <TableCell
      tabIndex={0}
      title={cellTitle(cell, view, place)}
      onClick={pickCol}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') pickCol()
      }}
      data-testid={isBest ? 'guide-cell-best' : 'guide-cell'}
      sx={cellSx(place, pick, best ? cell.rate / best.rate : 0, { lit, last })}
    >
      {isBest && <span aria-label="best">{'★ '}</span>}
      {(place === 2 || place === 3) && <PlaceBadge place={place} />}
      {formatGuideRate(view, cell.rate)}
      {cell.side !== null && (
        <Box
          component="span"
          data-testid={`guide-mode-badge-${cell.side}`}
          sx={{
            display: 'inline-block',
            ml: 0.5,
            px: '3px',
            py: '1px',
            borderRadius: '4px',
            border: '1px solid rgba(0,0,0,.55)',
            fontSize: 10.5,
            fontWeight: 800,
            lineHeight: 1.1,
            verticalAlign: 'middle',
            bgcolor: MODE_BADGE[cell.side].bg,
            color: MODE_BADGE[cell.side].fg
          }}
        >
          {cell.side}
        </Box>
      )}
    </TableCell>
  )
}

export default function GuideHeatmap(props: HeatProps): JSX.Element {
  const { table, sel, onSelect } = props
  const { flashed, flash } = useRowFlash()
  const byKey = useMemo(() => new Map(table.shown.map((c) => [`${c.zone}|${c.col}`, c])), [table])
  return (
    <Stack spacing={0.75}>
      <Box sx={{ overflowX: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <Table size="small" sx={{ borderCollapse: 'separate', borderSpacing: `${String(CELL_GAP)}px` }} data-testid="guide-heatmap">
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...ZONE_SX, zIndex: 6, color: 'text.disabled', fontSize: 11, textTransform: 'uppercase' }}>Zone</TableCell>
              {table.columns.map((col) => (
                <TableCell key={col} sx={{ border: 0, px: 0.5, textAlign: 'center', whiteSpace: 'nowrap' }}>
                  <ButtonBase
                    onClick={() => {
                      onSelect(col)
                    }}
                    data-testid="guide-col"
                    sx={{
                      px: 0.75,
                      py: 0.4,
                      borderRadius: 1,
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: sel === col ? 'text.primary' : 'text.secondary',
                      bgcolor: sel === col ? 'action.selected' : 'transparent',
                      boxShadow: sel === col ? 'inset 0 -2px 0 #d9b25f' : 'none'
                    }}
                  >
                    {colLabel(col)}
                  </ButtonBase>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {table.zones.map((zone) => (
              <TableRow key={zone} data-testid={flashed === zone ? 'guide-row-lit' : undefined}>
                <GuideZoneHead
                  zone={zone}
                  winner={table.winners.has(zone)}
                  merged={props.merged}
                  wishes={props.wishesFor(zone)}
                  onHide={props.onHide}
                  flashed={flashed === zone}
                  onFlash={flash}
                />
                {table.columns.map((col, i) => {
                  const cell = byKey.get(`${zone}|${col}`)
                  return (
                    <HeatCell
                      key={col}
                      cell={cell}
                      best={table.best.get(col)}
                      place={cell ? placeOf(table, cell) : null}
                      view={props.view}
                      pick={props.pick}
                      onSelect={onSelect}
                      lit={flashed === zone}
                      last={i === table.columns.length - 1}
                      onFlash={() => {
                        flash(zone)
                      }}
                    />
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Typography variant="caption" sx={{ color: 'text.disabled' }}>
        Shade: against the best zone in that range. {'★'} Solid gold: the best in the range, its zone name in gold.
        D0 to D4 is the difficulty (D0 the default, open world or instance), DC a Dungeon Crawl; all rank together. S / G
        badge: the side the number is (gold = solo, blue = group, as in the switch); under Either each cell shows its better
        side, never solo and group mixed, and the hover gives both. Rate picks the visits behind each number: your best
        visit, a typical one, or every visit pooled. A zone ranks once it passes the
        minimums above. Click a zone name or a cell to light its row for 5 seconds.{props.alternates && ' With "Show 2nd and 3rd best" on, a silver 2 and a bronze 3 mark the next fastest zones in each range.'}
      </Typography>
    </Stack>
  )
}
