// spells/LevelRange.tsx - a minimum and a maximum level, each optional: the Spells to share tab's list and its offers filter.

import type { JSX } from 'react'
import { TextField } from '@mui/material'

export interface LevelDraft {
  min: string
  max: string
}

const valid = (text: string): boolean => text === '' || (Number.isSafeInteger(Number(text)) && Number(text) >= 1)

/** The range typed, or null while it is not one (a fraction, zero, the minimum over the maximum). */
export function levelRangeOf({ min, max }: LevelDraft): { minLevel?: number; maxLevel?: number } | null {
  if (!valid(min) || !valid(max) || (min !== '' && max !== '' && Number(min) > Number(max))) return null
  return { ...(min === '' ? {} : { minLevel: Number(min) }), ...(max === '' ? {} : { maxLevel: Number(max) }) }
}

export function LevelRange({ draft, onChange, testId }: { draft: LevelDraft; onChange: (next: LevelDraft) => void; testId: string }): JSX.Element {
  const error = levelRangeOf(draft) === null
  const box = (key: keyof LevelDraft, label: string): JSX.Element => (
    <TextField
      size="small"
      type="number"
      label={label}
      error={error}
      value={draft[key]}
      onChange={(e) => {
        onChange({ ...draft, [key]: e.target.value })
      }}
      slotProps={{ htmlInput: { min: 1, step: 1 } }}
      sx={{ width: 110 }}
      data-testid={`${testId}-${key}`}
    />
  )
  return (
    <>
      {box('min', 'Min level')}
      {box('max', 'Max level')}
    </>
  )
}
