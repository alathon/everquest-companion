// loot/itemPage/ItemHeld.tsx — "You have N" and where, by the last inventory export (owner, 2026-12-16). The copies of
// every +N count, as the Loot table's In inventory column counts them, from the same per-storage exports the "Where:"
// hovers read (posky/ownedProgress.ts: the collection book and the depot's moves included); the exact slots are the
// newest export's own. Motes, fragments and runes are in no export: the log's own count answers for those.

import { useMemo, type JSX } from 'react'
import { Typography } from '@mui/material'
import { heldLines, heldSlots, heldTotal, type HeldLine } from '@shared/itemPage'
import { parseItemName } from '@shared/outputs/inventory'
import { GameCommand } from '../../../lib/GameCommand'
import { itemCountKey } from '../../../lib/itemName'
import { useCharacterSheet } from '../../character/useCharacterSheet'
import type { InventoryRow } from '../../inventory/reconcile'
import { exportTime } from '../../inventory/useHeldWhere'
import { isDumpBlindItem } from '../../posky/dumpBlindItems'
import { useOwnedProgress } from '../../posky/ownedProgress'
import { ItemPanel, Nothing, SUB_SX } from './parts'

/** The export keeps its `*` mark on a name; the counts drop it. */
const heldKey = (name: string): string => itemCountKey(parseItemName(name).base)

/** Slots named before "and N more"; the hover has them all. */
const SLOTS_SHOWN = 3

/** The newest export's own slots for the copies in the bags, worn or in a bank ("Bank3-Slot2"). */
function useSlots(item: string): string[] {
  const { sheet } = useCharacterSheet()
  return useMemo(() => heldSlots(sheet?.carry.rows ?? [], itemCountKey(item), heldKey), [sheet, item])
}

function Line({ line, newest }: { line: HeldLine; newest: number | undefined }): JSX.Element {
  const old = newest !== undefined && line.at < newest && line.storage !== 'collection'
  return (
    <Typography variant="body2" data-testid="item-held-line">
      {`${line.count.toLocaleString()} ${line.words}`}
      {line.tiers !== undefined && ` (${line.tiers})`}
      {old && ` (from the ${exportTime(line.at)} export)`}
    </Typography>
  )
}

/** The currency window's items, which no export lists: the log's count, when the Loot tab works one out. */
function Currency({ row }: { row: InventoryRow | undefined }): JSX.Element {
  const counted = row?.ledger === true
  return (
    <ItemPanel title={counted ? `You have ${row.net.toLocaleString()}` : 'How many you have'} testId="item-held">
      <Typography variant="caption" sx={SUB_SX}>
        {counted ? 'Counted from your log: an inventory export never lists these.' : 'An inventory export never lists these. See Loot > Currencies.'}
      </Typography>
    </ItemPanel>
  )
}

function Slots({ slots }: { slots: readonly string[] }): JSX.Element | null {
  if (slots.length === 0) return null
  const more = slots.length - SLOTS_SHOWN
  return (
    <Typography variant="caption" sx={SUB_SX} title={slots.join('\n')} data-testid="item-held-slots">
      {slots.slice(0, SLOTS_SHOWN).join(', ')}
      {more > 0 && ` and ${String(more)} more`}
    </Typography>
  )
}

function NoExport(): JSX.Element {
  return (
    <ItemPanel title="Do you have it?" testId="item-held">
      <Nothing>
        No inventory export yet. Type <GameCommand cmd="/outputfile inventory" /> in game.
      </Nothing>
    </ItemPanel>
  )
}

export function ItemHeld({ item, row }: { item: string; row?: InventoryRow | undefined }): JSX.Element | null {
  const [progress] = useOwnedProgress()
  const lines = useMemo(() => heldLines(progress?.inventoryStorages, itemCountKey(item), heldKey), [progress, item])
  const slots = useSlots(item)
  if (isDumpBlindItem(item)) return <Currency row={row} />
  if (progress === null) return null
  const source = progress.inventorySource
  if (source === undefined && lines.length === 0) return <NoExport />
  const newest = source?.generatedAt ?? source?.readAt
  const since = row?.sinceExport ?? 0
  return (
    <ItemPanel title={lines.length === 0 ? 'You have none' : `You have ${heldTotal(lines).toLocaleString()}`} testId="item-held">
      {lines.map((line) => (
        <Line key={line.storage} line={line} newest={newest} />
      ))}
      <Slots slots={slots} />
      {since > 0 && <Typography variant="body2">{`${since.toLocaleString()} more since, by your log`}</Typography>}
      <Typography variant="caption" sx={SUB_SX}>
        {newest === undefined ? 'from your last inventory export' : `from your last inventory export, ${exportTime(newest)}`}
      </Typography>
    </ItemPanel>
  )
}
