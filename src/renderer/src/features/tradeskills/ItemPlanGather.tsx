// tradeskills/ItemPlanGather.tsx — "What to gather" for N of a planned item: the tree's leaf
// materials rolled up through every made material, with need, have and to get, the price the
// player's log last showed for each, and a total only when every line still to get has a price.
// Under it, the materials made on the way.
//
// Numbers only: where each material comes from is said once, in "What it takes" above (owner,
// 2026-11-20: "do we really need to list where things come from again").
//
// The roll-up and every sentence are shared/tradeskillPlanGather.ts. The counts are for combines
// that succeed; nothing is added for failures, and the panel says why.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Box, Paper, Stack, TextField, Typography } from '@mui/material'
import { recipeFacts } from '@shared/tradeskillBook'
import {
  GATHER_EMPTY_TEXT,
  GATHER_NOTE,
  MAX_PLAN_COUNT,
  TO_GET_TIP,
  gatherHeading,
  gatherTotalText,
  lineCostText,
  makeText,
  unitText,
  type Gather,
  type GatherLine,
  type MakeLine
} from '@shared/tradeskillPlanGather'
import { Tooltip } from '../../lib/Tooltip'
import { ItemLabel } from './tradeskillLinks'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec, type ColumnSortState } from '../../lib/useTableSort'
import { SortLabel } from '../../lib/SortHeadCell'

/** Material, Need, Have, To get, Each, Cost. Held to a readable width: six short columns. */
const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: 'minmax(170px, 1fr) 56px 56px 60px 100px 92px',
  columnGap: 1.5,
  alignItems: 'start',
  maxWidth: 720,
  py: 0.25
} as const

const NUM = { variant: 'body2', align: 'right' } as const

/**
 * How many to gather for. The box holds what is typed; the plan takes it once it is a whole
 * number, and leaving the box shows the count in force again.
 */
function CountField({ count, onCount }: { count: number; onCount: (raw: string) => void }): JSX.Element {
  const [text, setText] = useState(String(count))
  useEffect(() => {
    setText(String(count))
  }, [count])
  return (
    <TextField
      size="small"
      type="number"
      label="How many"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        if (/^\d+$/.test(e.target.value)) onCount(e.target.value)
      }}
      onBlur={() => {
        setText(String(count))
      }}
      slotProps={{ htmlInput: { min: 1, max: MAX_PLAN_COUNT, 'data-testid': 'tradeskill-plan-count-input', 'aria-label': 'How many to gather for' } }}
      sx={{ width: 110 }}
    />
  )
}

type GatherCol = 'material' | 'need' | 'have' | 'toGet' | 'unit' | 'cost'

/** Starts in the tree's own order; a third click on a column returns to it. */
const GATHER_SORT: ColumnSortSpec<GatherCol> = {
  keys: ['material', 'need', 'have', 'toGet', 'unit', 'cost'],
  initial: null,
  natural: namesUpNumbersDown<GatherCol>(['material'])
}

function gatherValue(line: GatherLine, key: GatherCol): SortValue {
  if (key === 'material') return line.node.name
  if (key === 'need') return line.need
  if (key === 'have') return line.have
  if (key === 'toGet') return line.toGet
  if (key === 'unit') return line.unit
  return line.toGet === 0 ? null : line.copper
}

const HEADS: readonly { col: GatherCol; label: string; tip?: string }[] = [
  { col: 'material', label: 'Material' },
  { col: 'need', label: 'Need' },
  { col: 'have', label: 'Have' },
  { col: 'toGet', label: 'To get', tip: TO_GET_TIP },
  { col: 'unit', label: 'Last paid' },
  { col: 'cost', label: 'Cost' }
]

function Heads({ sort }: { sort: ColumnSortState<GatherCol> }): JSX.Element {
  return (
    <Box sx={{ ...GRID_SX, color: 'text.secondary', borderBottom: 1, borderColor: 'divider', mb: 0.5 }}>
      {HEADS.map((h) => {
        const label = (
          <Typography variant="caption" align={h.col === 'material' ? undefined : 'right'}>
            <SortLabel col={h.col} state={sort} testid={`tradeskill-plan-gather-sort-${h.col}`}>
              {h.label}
            </SortLabel>
          </Typography>
        )
        return h.tip === undefined ? (
          <Box key={h.col}>{label}</Box>
        ) : (
          <Tooltip key={h.col} title={h.tip}>
            {label}
          </Tooltip>
        )
      })}
    </Box>
  )
}

function LeafRow({ line }: { line: GatherLine }): JSX.Element {
  const { node } = line
  return (
    <Box sx={GRID_SX} data-testid="tradeskill-plan-gather-line">
      {node.linked ? <ItemLabel name={node.name} recipe={{ key: node.key }} /> : <Typography variant="body2">{node.name}</Typography>}
      <Typography {...NUM} data-testid="tradeskill-plan-gather-need">
        {line.need}
      </Typography>
      <Typography {...NUM} sx={{ color: 'text.secondary' }} data-testid="tradeskill-plan-gather-have">
        {line.have ?? ''}
      </Typography>
      <Typography {...NUM} sx={{ color: line.toGet === 0 ? 'success.main' : 'text.primary', fontWeight: 600 }} data-testid="tradeskill-plan-gather-toget">
        {line.toGet}
      </Typography>
      <Typography {...NUM} sx={{ color: 'text.secondary' }}>
        {unitText(line)}
      </Typography>
      <Typography {...NUM} data-testid="tradeskill-plan-gather-cost">
        {lineCostText(line)}
      </Typography>
    </Box>
  )
}

function MadeRow({ line }: { line: MakeLine }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.25, flexWrap: 'wrap' }} data-testid="tradeskill-plan-make-line">
      <ItemLabel name={line.node.name} recipe={{ key: line.recipe.key, id: line.recipe.id }} />
      <Typography variant="body2">
        {line.need} needed, {makeText(line)}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {recipeFacts(line.recipe, true)}
      </Typography>
    </Stack>
  )
}

export interface ItemPlanGatherProps {
  gather: Gather
  /** The planned item's name, for the heading. */
  item: string
  onCount: (raw: string) => void
}

export function ItemPlanGather({ gather, item, onCount }: ItemPlanGatherProps): JSX.Element {
  const total = gatherTotalText(gather)
  const sort = useColumnSort(TABLE_SORT_KEYS.tradeskillGather, GATHER_SORT)
  const leaves = useMemo(() => sortByColumn(gather.leaves, sort.sort, gatherValue, (l) => l.node.name), [gather.leaves, sort.sort])
  return (
    <Paper variant="outlined" sx={{ p: 1.5, minWidth: 0 }} data-testid="tradeskill-plan-gather">
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 0.75, flexWrap: 'wrap', rowGap: 0.5 }}>
        <Typography variant="subtitle2" data-testid="tradeskill-plan-gather-heading">
          {gatherHeading(gather.count, item)}
        </Typography>
        <CountField count={gather.count} onCount={onCount} />
      </Stack>
      {gather.leaves.length === 0 && gather.made.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="tradeskill-plan-gather-empty">
          {GATHER_EMPTY_TEXT}
        </Typography>
      ) : (
        <>
          <Heads sort={sort} />
          {leaves.map((line) => (
            <LeafRow key={line.node.id} line={line} />
          ))}
          {total !== '' && (
            <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }} data-testid="tradeskill-plan-gather-total">
              {total}
            </Typography>
          )}
          {gather.made.length > 0 && (
            <Box sx={{ mt: 1 }} data-testid="tradeskill-plan-gather-made">
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Made on the way
              </Typography>
              {gather.made.map((line) => (
                <MadeRow key={line.node.id} line={line} />
              ))}
            </Box>
          )}
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.75 }} data-testid="tradeskill-plan-gather-note">
            {GATHER_NOTE}
          </Typography>
        </>
      )}
    </Paper>
  )
}
