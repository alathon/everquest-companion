import type { JSX } from 'react'
import { Button, MenuItem, Stack, TextField } from '@mui/material'
import type { LootSearchMode } from '@shared/lootSearch'

interface Props {
  query: string
  clauses: readonly string[]
  mode: LootSearchMode
  onQuery: (value: string) => void
  onClauses: (value: string[]) => void
  onMode: (value: LootSearchMode) => void
  firstLabel?: string
  firstTestId?: string
  maxLength?: number
}

/** The same literal-clause editor in Loot and in a pinned Overview search. */
export function LootSearchClauses({ query, clauses, mode, onQuery, onClauses, onMode, firstLabel = 'Search looted item', firstTestId, maxLength }: Props): JSX.Element {
  return (
    <Stack spacing={1} sx={{ minWidth: 260 }}>
      <TextField size="small" label={firstLabel} value={query} onChange={(e) => onQuery(e.target.value)} slotProps={{ htmlInput: { 'data-testid': firstTestId, maxLength } }} />
      {clauses.map((clause, index) => (
        <Stack direction="row" spacing={1} key={index}>
          <TextField size="small" label={`Item clause ${String(index + 2)}`} value={clause} slotProps={{ htmlInput: { maxLength } }} onChange={(e) => onClauses(clauses.map((v, i) => i === index ? e.target.value : v))} />
          <Button aria-label={`Remove item clause ${String(index + 2)}`} onClick={() => onClauses(clauses.filter((_v, i) => i !== index))}>Remove</Button>
        </Stack>
      ))}
      <Stack direction="row" spacing={1}>
        <Button size="small" onClick={() => onClauses([...clauses, ''])}>Add clause</Button>
        {clauses.length > 0 && <TextField select size="small" label="Match" value={mode} onChange={(e) => onMode(e.target.value === 'all' ? 'all' : 'any')}>
          <MenuItem value="any">Match any (OR)</MenuItem>
          <MenuItem value="all">Match all (AND)</MenuItem>
        </TextField>}
      </Stack>
    </Stack>
  )
}
