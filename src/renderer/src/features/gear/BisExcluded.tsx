// gear/BisExcluded.tsx — EXCLUDING AN ITEM FROM THE BEST IN SLOT SHEET, AND PUTTING IT BACK (Malkil,
// 2026-12-12). The button sits beside the wish list's on each card and next-best row; the chip in the
// controls counts what is excluded and opens the list. The store is excludedItems.ts.

import { useMemo, useState, type JSX, type MouseEvent } from 'react'
import { Button, Chip, IconButton, Link, Popover, Stack, Tooltip, Typography } from '@mui/material'
import BlockIcon from '@mui/icons-material/Block'
import type { GearRow } from '@shared/planner/gear'
import { ItemIcon } from '../../lib/ItemIcon'
import type { ExcludedItems } from './excludedItems'

export function ExcludeButton({ row, excluded }: { row: GearRow; excluded: ExcludedItems }): JSX.Element {
  return (
    <Tooltip title={excluded.blocked ?? 'Exclude item: never recommend it to this character. The Excluded chip above puts it back.'}>
      {/* The span carries the hover while the button is greyed. */}
      <span>
        <IconButton
          size="small"
          data-testid="bis-exclude"
          aria-label="Exclude item"
          disabled={excluded.blocked !== null}
          onClick={(e: MouseEvent) => {
            e.stopPropagation()
            excluded.toggle(row.key)
          }}
          sx={{ p: 0.25, color: 'text.secondary' }}
        >
          <BlockIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </span>
    </Tooltip>
  )
}

/** The excluded items by name, A to Z; a key the item data no longer holds shows as itself, so it can still be put back. */
function useExcludedNames(rows: readonly GearRow[], keys: ReadonlySet<string>): { key: string; name: string }[] {
  return useMemo(() => {
    const names = new Map<string, string>()
    if (keys.size > 0) for (const r of rows) if (keys.has(r.key)) names.set(r.key, r.name)
    return [...keys].map((key) => ({ key, name: names.get(key) ?? key })).sort((a, b) => a.name.localeCompare(b.name))
  }, [rows, keys])
}

/** "Excluded (n)", drawn only while something is: opens the list, each item with its way back. */
export function ExcludedChip({ rows, excluded, onOpenLoot }: { rows: readonly GearRow[]; excluded: ExcludedItems; onOpenLoot?: (item: string) => void }): JSX.Element | null {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const items = useExcludedNames(rows, excluded.keys)
  if (items.length === 0) return null
  return (
    <>
      <Chip size="small" variant="outlined" label={`Excluded (${String(items.length)})`} title="Items you took off this sheet. Click to see them and put them back." data-testid="bis-excluded" onClick={(e) => setAnchor(e.currentTarget)} />
      {anchor !== null && (
        <Popover open anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
          <Stack spacing={0.5} sx={{ p: 1.5, width: 340, maxHeight: 420, overflow: 'auto' }} data-testid="bis-excluded-list">
            <Typography variant="overline" sx={{ color: 'text.secondary' }}>Excluded items</Typography>
            {items.map((i) => (
              <Stack key={i.key} direction="row" spacing={0.75} sx={{ alignItems: 'center' }} data-testid="bis-excluded-row">
                <ItemIcon name={i.name} />
                <Link component="button" variant="body2" underline="hover" onClick={() => onOpenLoot?.(i.name)} sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflowWrap: 'anywhere' }}>
                  {i.name}
                </Link>
                <Button size="small" onClick={() => excluded.toggle(i.key)} data-testid="bis-excluded-back">Put back</Button>
              </Stack>
            ))}
          </Stack>
        </Popover>
      )}
    </>
  )
}
