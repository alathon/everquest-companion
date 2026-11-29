// leveling/guide/GuideHeatmap.tsx — zones down the side, level ranges across, each range's winner
// filled solid with a star and a glow, and the zones that win any range named in gold (owner,
// 2026-11-28: the winner must stand out "more drastic"). A click on a range's head or a cell picks
// the range the ranked list below shows.

import { useMemo, type JSX, type KeyboardEvent } from 'react'
import { Box, ButtonBase, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, type SxProps, type Theme } from '@mui/material'
import {
  AT_CAP,
  formatGuideHours,
  formatGuideRate,
  guideUnit,
  zoneKind,
  type GuideCell,
  type GuidePick,
  type GuideTable,
  type GuideView
} from '@shared/levelingGuide'
import { bestFill, bestGlow, cellShade, INK_ON_FILL } from './guideColors'

export const colLabel = (col: string): string => (col === AT_CAP ? 'At 50' : col)

const ZONE_SX = {
  position: 'sticky',
  left: 0,
  zIndex: 3,
  bgcolor: 'background.paper',
  border: 0,
  py: 0.5,
  px: 1,
  whiteSpace: 'nowrap',
  minWidth: 190,
  maxWidth: 300,
  overflow: 'hidden',
  textOverflow: 'ellipsis'
} as const

interface HeatProps {
  table: GuideTable
  view: GuideView
  /** the shading pick (Potential always shades as All) */
  pick: GuidePick
  sel: string | null
  onSelect: (col: string) => void
}

function cellTitle(c: GuideCell, view: GuideView): string {
  const rate = (r: number | null): string => (r === null ? 'none' : `${formatGuideRate(view, r)} ${guideUnit(view)}`)
  const lines = [`${c.zone} - ${colLabel(c.col)}`, `${formatGuideRate(view, c.rate)} ${guideUnit(view)} over ${formatGuideHours(c.hours)}`]
  if (view === 'potential') lines.push(`${String(c.motes)} Major Potential looted`)
  else lines.push(`Solo ${rate(c.soloRate)}`, `Group ${rate(c.groupRate)}`)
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

function cellSx(isBest: boolean, pick: GuidePick, share: number): SxProps<Theme> {
  if (isBest) {
    return { ...BASE_CELL_SX, bgcolor: bestFill(pick), color: INK_ON_FILL, fontWeight: 800, fontSize: 14.5, boxShadow: bestGlow(pick), zIndex: 2 }
  }
  return { ...BASE_CELL_SX, bgcolor: cellShade(pick, share), color: share > 0.7 ? 'text.primary' : 'text.secondary', fontWeight: 600, fontSize: 12.5 }
}

interface CellProps {
  cell: GuideCell | undefined
  best: GuideCell | undefined
  view: GuideView
  pick: GuidePick
  onSelect: (col: string) => void
}

function HeatCell({ cell, best, view, pick, onSelect }: CellProps): JSX.Element {
  if (cell === undefined) return <TableCell sx={{ border: 0, bgcolor: 'divider', opacity: 0.35, borderRadius: 1 }} />
  const isBest = best === cell
  const pickCol = (): void => {
    onSelect(cell.col)
  }
  return (
    <TableCell
      tabIndex={0}
      title={cellTitle(cell, view)}
      onClick={pickCol}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') pickCol()
      }}
      data-testid={isBest ? 'guide-cell-best' : 'guide-cell'}
      sx={cellSx(isBest, pick, best ? cell.rate / best.rate : 0)}
    >
      {isBest && <span aria-label="best">{'★ '}</span>}
      {formatGuideRate(view, cell.rate)}
      {cell.only !== null && (
        <Box component="span" sx={{ fontSize: 10, opacity: 0.75, ml: 0.4 }}>
          {cell.only}
        </Box>
      )}
    </TableCell>
  )
}

function ZoneHead({ zone, winner }: { zone: string; winner: boolean }): JSX.Element {
  return (
    <TableCell component="th" scope="row" sx={ZONE_SX} title={zone}>
      <Box
        component="span"
        sx={{ fontSize: 10, fontWeight: 700, color: 'text.secondary', border: 1, borderColor: 'divider', borderRadius: 0.5, px: 0.5, mr: 0.75 }}
      >
        {zoneKind(zone)}
      </Box>
      <Box component="span" sx={winner ? { color: 'primary.main', fontWeight: 700 } : { fontWeight: 500 }}>
        {zone}
      </Box>
    </TableCell>
  )
}

export default function GuideHeatmap(props: HeatProps): JSX.Element {
  const { table, sel, onSelect } = props
  const byKey = useMemo(() => new Map(table.shown.map((c) => [`${c.zone}|${c.col}`, c])), [table])
  return (
    <Stack spacing={0.75}>
      <Box sx={{ overflowX: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <Table size="small" sx={{ borderCollapse: 'separate', borderSpacing: '2px' }} data-testid="guide-heatmap">
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...ZONE_SX, color: 'text.disabled', fontSize: 11, textTransform: 'uppercase' }}>Zone</TableCell>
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
              <TableRow key={zone}>
                <ZoneHead zone={zone} winner={table.winners.has(zone)} />
                {table.columns.map((col) => (
                  <HeatCell
                    key={col}
                    cell={byKey.get(`${zone}|${col}`)}
                    best={table.best.get(col)}
                    view={props.view}
                    pick={props.pick}
                    onSelect={onSelect}
                  />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Typography variant="caption" sx={{ color: 'text.disabled' }}>
        Shade: against the best zone in that range. {'★'} Solid gold: the best in the range, its zone name in gold.
        D0 to D4 is the difficulty (D0 the default, open world or instance), DC a Dungeon Crawl; all rank together. S or
        G after a number: that zone had only solo or only group time. A zone needs 5+ minutes in a range
        {props.view === 'levels' ? ' and 0.5+ levels' : ''} to count.
      </Typography>
    </Stack>
  )
}
