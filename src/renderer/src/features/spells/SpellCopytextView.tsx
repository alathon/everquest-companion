import { type JSX, useMemo, useState } from 'react'
import { Alert, Button, List, ListItem, ListItemText, MenuItem, Stack, TextField, Typography } from '@mui/material'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import { CLASS_ABBRS, type ClassAbbr } from '@shared/classCombo'
import { classDisplayName } from '@shared/spellLevels'
import type { SpellCopytextFilters, SpellCopytextResult } from '@shared/spellCopytext'
import OutputKindLine from '../../components/OutputKindLine'
import { copyText } from '../../lib/clipboard'
import { useSpellCopytext } from './useSpellCopytext'

function levelValue(value: string): number | undefined {
  return value === '' ? undefined : Number(value)
}

function validLevel(value: string): boolean {
  return value === '' || (Number.isSafeInteger(Number(value)) && Number(value) >= 1)
}

function makeFilters(cls: ClassAbbr | '', minimum: string, maximum: string): SpellCopytextFilters | null {
  if (!validLevel(minimum) || !validLevel(maximum)) return null
  if (minimum !== '' && maximum !== '' && Number(minimum) > Number(maximum)) return null
  return {
    ...(cls === '' ? {} : { class: cls }),
    ...(minimum === '' ? {} : { minLevel: levelValue(minimum) }),
    ...(maximum === '' ? {} : { maxLevel: levelValue(maximum) })
  }
}

function ScrollList({ valid, result }: { valid: boolean; result: SpellCopytextResult | null }): JSX.Element {
  if (!valid) return <Alert severity="warning">Use whole levels of 1 or higher, with minimum no greater than maximum.</Alert>
  if (result === null) return <Typography role="status">Reading inventory…</Typography>
  if (result.status === 'missing') return <Alert severity="info">No inventory export for this character. Type /outputfile inventory in game, then Refresh.</Alert>
  if (result.status === 'error') return <Alert severity="error">Could not read the inventory. Try Refresh.</Alert>
  if (result.rows.length === 0) return <Typography data-testid="spell-copytext-empty">No carried Spell: scrolls match these filters.</Typography>
  return (
    <List dense sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {result.rows.map((row) => (
        <ListItem key={row.name} divider data-testid="spell-copytext-row">
          <ListItemText primary={row.name} secondary={row.classLevels || 'Unknown classes / levels'} />
          <Typography variant="body2" color="text.secondary">{row.count} carried</Typography>
        </ListItem>
      ))}
    </List>
  )
}

export default function SpellCopytextView(): JSX.Element {
  const [cls, setClass] = useState<ClassAbbr | ''>('')
  const [minimum, setMinimum] = useState('')
  const [maximum, setMaximum] = useState('')
  const filters = useMemo(() => makeFilters(cls, minimum, maximum), [cls, minimum, maximum])
  const valid = filters !== null
  const { result, refresh } = useSpellCopytext(filters)
  const [copied, setCopied] = useState<{ result: typeof result; ok: boolean } | null>(null)
  const feedback = copied?.result === result && result !== null ? copied : null
  const text = result?.status === 'ready' ? result.copyText : ''
  return (
    <Stack spacing={1.5} sx={{ height: '100%', minHeight: 0 }} data-testid="spell-copytext-view">
      <Typography variant="body2" color="text.secondary">
        Spell scrolls carried in your inventory and bags, from your latest inventory export. Bank and stored items are excluded. Each spell is copied once.
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField select size="small" label="Class" value={cls} onChange={(e) => setClass(e.target.value as ClassAbbr | '')} sx={{ minWidth: 170 }} data-testid="spell-copytext-class">
          <MenuItem value="">All classes</MenuItem>
          {CLASS_ABBRS.map((value) => <MenuItem key={value} value={value}>{classDisplayName(value)}</MenuItem>)}
        </TextField>
        <TextField size="small" type="number" label="Minimum level" value={minimum} onChange={(e) => setMinimum(e.target.value)} slotProps={{ htmlInput: { min: 1, step: 1 } }} sx={{ width: 150 }} data-testid="spell-copytext-min" />
        <TextField size="small" type="number" label="Maximum level" value={maximum} onChange={(e) => setMaximum(e.target.value)} slotProps={{ htmlInput: { min: 1, step: 1 } }} sx={{ width: 150 }} data-testid="spell-copytext-max" />
        <Button size="small" variant="outlined" onClick={refresh}>Refresh</Button>
        <Button size="small" variant="contained" startIcon={<ContentCopyIcon />} disabled={!text} data-testid="spell-copytext-copy" onClick={() => { void copyText(text).then((ok) => setCopied({ result, ok })) }}>
          Copy to clipboard
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">Levels use each class’s listed spell level. Unknown spells appear only without filters.</Typography>
      <OutputKindLine kind="inventory" quiet loadedAt={result?.loadedAt ?? null} why="Type /outputfile inventory in game to update the carried scrolls, then Refresh." />
      <ScrollList valid={valid} result={result} />
      {feedback && <Alert severity={feedback.ok ? 'success' : 'error'} role="status">{feedback.ok ? 'Copied to clipboard.' : 'Could not copy to clipboard. Try again.'}</Alert>}
    </Stack>
  )
}
