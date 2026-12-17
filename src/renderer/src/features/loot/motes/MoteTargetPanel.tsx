// motes/MoteTargetPanel.tsx — what is being upgraded, from where to where, and what there is to spend on it.

import type { JSX } from 'react'
import { Box, Button, IconButton, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { ITEM_MERGE_MAX_TIER } from '@shared/itemStats'
import { BEYOND_LEVEL } from '@shared/moteCalc'
import { barMax, MOTE_COUNT_MAX, MOTE_VOIDS_MAX, settleMoteCalc, voidRoom, withKind, withoutCopies, type MoteCalcState, type SpareCopies } from '@shared/moteCalcState'
import { MOTE_KINDS, VOID_STEP } from '@shared/moteCalcText'
import DraftNumberField from '../../../components/DraftNumberField'
import { FilterChip, FilterChips } from '../../../components/FilterChip'
import { ItemIcon } from '../../../lib/ItemIcon'
import { KnownItemTooltip } from '../../../lib/KnownItemTooltip'
import { MoteHoldings, wholeUpTo } from './MoteHoldings'
import { setMoteCalc, useMoteCalc } from './moteStore'

const patch = (p: Partial<MoteCalcState>): void => setMoteCalc((s) => settleMoteCalc({ ...s, ...p }))

interface LevelPickProps {
  label: string
  value: number
  from: number
  to: number
  testId: string
  onPick: (n: number) => void
}

function LevelPick({ label, value, from, to, testId, onPick }: LevelPickProps): JSX.Element {
  return (
    <TextField select size="small" label={label} value={value} onChange={(e) => onPick(Number(e.target.value))} sx={{ width: 84 }} data-testid={testId}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
        <MenuItem key={n} value={n}>
          {`+${String(n)}`}
        </MenuItem>
      ))}
    </TextField>
  )
}

function Levels({ s }: { s: MoteCalcState }): JSX.Element {
  const max = barMax(s.kind, s.cur)
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <LevelPick label="Now" value={s.cur} from={0} to={ITEM_MERGE_MAX_TIER} testId="mote-now" onPick={(cur) => patch({ cur, x: 0 })} />
      {max > 0 && (
        <DraftNumberField
          key={s.cur}
          size="small"
          label={`Progress, of ${(max + 1).toLocaleString('en-US')}`}
          value={s.x}
          parse={wholeUpTo(max)}
          delayMs={200}
          onCommit={(x) => patch({ x })}
          slotProps={{ htmlInput: { min: 0, max, inputMode: 'numeric', 'data-testid': 'mote-progress' } }}
          sx={{ width: 130 }}
        />
      )}
      <LevelPick label="Want" value={s.want} from={s.cur + 1} to={BEYOND_LEVEL} testId="mote-want" onPick={(want) => patch({ want })} />
    </Stack>
  )
}

function Voids({ s }: { s: MoteCalcState }): JSX.Element {
  const room = voidRoom(s)
  return (
    <Box>
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mb: 0.5 }}>
        {`${VOID_STEP}s to spend: each lifts a whole level, the last ones here`}
      </Typography>
      <FilterChips label={`${VOID_STEP}s to spend`}>
        {Array.from({ length: MOTE_VOIDS_MAX + 1 }, (_, n) => (
          <FilterChip
            key={n}
            label={String(n)}
            on={s.voids === n}
            disabled={n > room}
            title={n > room ? 'More than the steps shown' : undefined}
            onChange={() => patch({ voids: n })}
            testId={`mote-voids-${String(n)}`}
          />
        ))}
      </FilterChips>
    </Box>
  )
}

/** One pile of spare copies: how many, at which level. */
function CopiesRow({ c, onEdit, onRemove }: { c: SpareCopies; onEdit: (c: SpareCopies) => void; onRemove: () => void }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="mote-copies">
      <DraftNumberField
        size="small"
        label="Spare"
        value={c.n}
        parse={wholeUpTo(MOTE_COUNT_MAX)}
        delayMs={200}
        onCommit={(n) => onEdit({ ...c, n })}
        slotProps={{ htmlInput: { min: 0, inputMode: 'numeric' } }}
        sx={{ width: 80 }}
      />
      <LevelPick label="At" value={c.tier} from={0} to={ITEM_MERGE_MAX_TIER - 1} testId="mote-copies-at" onPick={(tier) => onEdit({ ...c, tier })} />
      <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1 }}>
        {`worth ${(2 ** c.tier).toLocaleString('en-US')} each`}
      </Typography>
      <IconButton size="small" aria-label="Remove these copies" onClick={onRemove}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

/** Spare copies of the item: a +N copy merges for 2^N points. */
function Copies({ s }: { s: MoteCalcState }): JSX.Element {
  return (
    <Stack spacing={1}>
      {s.copies.map((c, i) => (
        <CopiesRow
          key={`${String(i)}/${String(s.copies.length)}`}
          c={c}
          onEdit={(next) => patch({ copies: s.copies.map((x, k) => (k === i ? next : x)) })}
          onRemove={() => setMoteCalc((now) => withoutCopies(now, i))}
        />
      ))}
      <Box>
        <Button size="small" variant="outlined" onClick={() => patch({ copies: [...s.copies, { tier: 4, n: 1 }] })} data-testid="mote-copies-add">
          Add spare copies of the item
        </Button>
      </Box>
    </Stack>
  )
}

/** The item the numbers came from, when one did. */
function ItemLine({ name }: { name: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="mote-item">
      <ItemIcon name={name} />
      <KnownItemTooltip name={name}>
        <Typography variant="subtitle2" component="span">
          {name}
        </Typography>
      </KnownItemTooltip>
      <IconButton size="small" aria-label="Forget this item" title="Keep the numbers, drop the name" onClick={() => patch({ name: '' })}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

export function MoteTargetPanel(): JSX.Element {
  const s = useMoteCalc()
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack spacing={1.75}>
        <FilterChips label="What to upgrade">
          {MOTE_KINDS.map((k) => (
            <FilterChip key={k.kind} label={k.label} on={s.kind === k.kind} onChange={() => setMoteCalc((now) => withKind(now, k.kind))} testId={`mote-kind-${k.kind}`} />
          ))}
        </FilterChips>
        {s.kind === 'item' && s.name !== '' && <ItemLine name={s.name} />}
        <Levels s={s} />
        <MoteHoldings />
        <Voids s={s} />
        {s.kind === 'item' && s.cur < ITEM_MERGE_MAX_TIER && <Copies s={s} />}
      </Stack>
    </Paper>
  )
}
