// inventory/CountChips.tsx — a row of press-one filter buttons, each with its count: where an item is
// (Everything you carry, the Inventory tab) and what it is for (the Inventory tab). Out of character/CarryAll.tsx
// on 2026-12-16. A pressed button pressed again lets go, so nobody has to find the first one to undo a click.

import type { JSX } from 'react'
import { Chip, Stack } from '@mui/material'

export interface CountChip {
  id: string
  label: string
  /** null while it is being worked out */
  count: number | null
  title?: string
}

const words = (label: string, count: number | null): string => `${label} ${count === null ? '…' : String(count)}`

function OneChip({ chip, on, testId, onClick }: { chip: CountChip; on: boolean; testId: string; onClick: () => void }): JSX.Element {
  return (
    <Chip
      label={words(chip.label, chip.count)}
      size="small"
      data-testid={testId}
      aria-pressed={on}
      title={chip.title}
      color={on ? 'primary' : 'default'}
      variant={on ? 'filled' : 'outlined'}
      onClick={onClick}
    />
  )
}

export function CountChips({
  chips,
  value,
  onPick,
  testId,
  label,
  all
}: {
  chips: readonly CountChip[]
  /** the pressed button's id, or null for none */
  value: string | null
  onPick: (id: string | null) => void
  /** each button's test id is `<testId>-<id>` */
  testId: string
  /** what the row filters by, for a screen reader */
  label: string
  /** a first button that stands for "no filter" (its id is `all`) */
  all?: Omit<CountChip, 'id'>
}): JSX.Element {
  return (
    <Stack direction="row" useFlexGap role="group" aria-label={label} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {all !== undefined && <OneChip chip={{ ...all, id: 'all' }} on={value === null} testId={`${testId}-all`} onClick={() => onPick(null)} />}
      {chips.map((c) => (
        <OneChip key={c.id} chip={c} on={value === c.id} testId={`${testId}-${c.id}`} onClick={() => onPick(value === c.id ? null : c.id)} />
      ))}
    </Stack>
  )
}
