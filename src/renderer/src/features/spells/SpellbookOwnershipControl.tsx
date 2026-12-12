import type { JSX } from 'react'
import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { SpellbookQuery } from '@shared/spellbook'
import type { useSpellbookOwnership } from './useSpellbookOwnership'

export default function SpellbookOwnershipControl({ query, onQuery, ownership }: {
  query: SpellbookQuery
  onQuery: (next: SpellbookQuery) => void
  ownership: ReturnType<typeof useSpellbookOwnership>
}): JSX.Element {
  const available = ownership.owned !== null
  const status = ownership.loading ? 'Reading spellbook export…'
    : ownership.error ? 'Could not read the spellbook export.'
    : available && ownership.book != null ? `Exported ${new Date(ownership.book.at).toLocaleString()}. Newer logged scribing is included.`
    : 'No spellbook export available for this character.'
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <TextField select size="small" label="My spellbook" value={query.ownership ?? 'all'}
        onChange={(e) => onQuery({ ...query, ownership: e.target.value === 'all' ? undefined : e.target.value as SpellbookQuery['ownership'] })}
        sx={{ minWidth: 200 }} data-testid="spellbook-ownership">
        <MenuItem value="all">Show all</MenuItem>
        <MenuItem value="owned" disabled={!available}>Spells I have</MenuItem>
        <MenuItem value="missing" disabled={!available}>Spells I don't have</MenuItem>
      </TextField>
      <Button size="small" onClick={ownership.refresh} disabled={ownership.loading}>Refresh spellbook</Button>
      <Typography variant="caption" color="text.secondary">
        {status} Run <code>/outputfile spellbook</code> in game, then refresh to update it.
      </Typography>
    </Stack>
  )
}
