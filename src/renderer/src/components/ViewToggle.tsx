// ViewToggle — one of a few ways to look at the same list, joined like the Quests tab's [Graph | List]: the picked
// one stays pressed. Both choices are named, so neither reads as a filter that is off (owner, 2026-12-16;
// AGENTS.md "UI conventions", WHICH CONTROL). An on/off filter is `FilterChip.tsx`.

import type { JSX } from 'react'
import { ToggleButton, ToggleButtonGroup } from '@mui/material'

export interface ViewChoiceOption<T extends string> {
  value: T
  label: string
  title?: string
  testId?: string
}

export function ViewToggle<T extends string>({ label, value, options, onChange, testId }: { label: string; value: T; options: readonly ViewChoiceOption<T>[]; onChange: (v: T) => void; testId?: string }): JSX.Element {
  return (
    <ToggleButtonGroup exclusive size="small" value={value} onChange={(_e, v: T | null) => v !== null && onChange(v)} aria-label={label} data-testid={testId}>
      {options.map((o) => (
        <ToggleButton key={o.value} value={o.value} title={o.title} data-testid={o.testId} sx={{ whiteSpace: 'nowrap' }}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
