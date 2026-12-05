// pets/PetExaltationsWish.tsx: Proc Exaltations to go get (owner, 2026-12-04): items whose proc the
// pet can fire at its level, that fit the pet's weapons, whose exaltation you do not own, at least
// as high as the best you own (shared/pets/petExaltWish.ts). Where each drops (the mob opens on Mobs,
// the zone on Maps, both copyable); Add puts the item on the app's Wish list.

import { useContext, useMemo, type JSX } from 'react'
import { Box, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { ownedItemText, type ProcWish, type ProcWishRow } from '@shared/pets/petExaltWish'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { CellLink } from '../../lib/CellLink'
import { dropMobTarget, dropZoneTarget } from '../gear/dropLinks'
import { useWishlist } from '../wishlist/useWishlist'
import WishToggle from '../wishlist/WishToggle'
import { wishFromGear } from '../wishlist/wishSearch'
import { CopyButton } from '../combat/CopyButton'
import { ItemName, PetsNavContext } from './petsBits'

type Col = 'item' | 'proc' | 'needs' | 'fits' | 'mob' | 'zone' | 'wish'
const SORT: ColumnSortSpec<Col> = { keys: ['item', 'proc', 'needs', 'fits', 'mob', 'zone', 'wish'], initial: null, natural: namesUpNumbersDown<Col>(['item', 'proc', 'fits', 'mob', 'zone']) }

function Drops({ r }: { r: ProcWishRow }): JSX.Element {
  const nav = useContext(PetsNavContext)
  const mob = r.row.dropMobs?.[0]
  const zone = r.row.dropZones?.[0]
  const zoneTarget = zone ? dropZoneTarget(zone) : null
  const where = [mob, zone].filter(Boolean).join(', ')
  return (
    <>
      <TableCell>
        {mob ? (nav.openMob ? <CellLink text={mob} onOpen={() => nav.openMob?.(dropMobTarget(mob, r.row.dropPages?.[0] ?? ''))} /> : mob) : <Typography variant="caption" color="text.secondary">not on a mob page</Typography>}
        {r.ownedItem && <Box sx={{ fontSize: 11, color: 'success.main' }}>{ownedItemText(r.ownedItem)}</Box>}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {zone && zoneTarget && nav.openZone ? <CellLink text={zone} onOpen={() => nav.openZone?.(zoneTarget)} /> : (zone ?? '')}
        {where && <CopyButton getText={() => `${r.row.name} - ${where}`} title="Copy where it drops" />}
      </TableCell>
    </>
  )
}

export function PetExaltationsWish({ wish, petLevel }: { wish: ProcWish; petLevel: number | null }): JSX.Element {
  const wishes = useWishlist()
  const wished = useMemo(() => new Set(wishes.list.entries.map((e) => e.itemKey)), [wishes.list])
  const sort = useColumnSort(TABLE_SORT_KEYS.petsExaltWish, SORT)
  const rows = useMemo(() => {
    const valueOf = (r: ProcWishRow, k: Col): SortValue =>
      k === 'item' ? r.row.name : k === 'proc' ? r.effect.name : k === 'needs' ? (r.effect.reqLevel ?? 0) : k === 'fits' ? r.fits.join(' ') : k === 'mob' ? (r.row.dropMobs?.[0] ?? null) : k === 'zone' ? (r.row.dropZones?.[0] ?? null) : wished.has(r.row.key) ? 1 : 0
    return sortByColumn(wish.rows, sort.sort, valueOf, (r) => r.row.name)
  }, [wish.rows, sort.sort, wished])
  const head = (c: Col, label: string, right = false): JSX.Element => (
    <SortHeadCell col={c} state={sort} align={right ? 'right' : 'left'} testid={`pets-exalt-wish-sort-${c}`}>{label}</SortHeadCell>
  )
  const owned = wish.bestOwned > 0 ? `The best you own for the pet's weapons needs ${String(wish.bestOwned)}.` : "You own none that fits the pet's weapons."
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="pets-exalt-wish">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'baseline', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Proc Exaltations to go get</Typography>
        <Typography variant="caption" color="text.secondary">{`Procs the pet fires at level ${String(petLevel ?? '?')} that fit its weapons and you do not own, highest level first. ${owned}`}</Typography>
      </Stack>
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Nothing to go get: you own a proc at the highest level the pet fires.</Typography>
      ) : (
        <Box sx={{ overflow: 'auto', maxHeight: 420 }}>
          <Table size="small" stickyHeader data-testid="pets-exalt-wish-table">
            <TableHead>
              <TableRow>{head('item', 'Item')}{head('proc', 'Proc')}{head('needs', 'Needs', true)}{head('fits', 'Fits pet slot')}{head('mob', 'Drops from')}{head('zone', 'Zone')}{head('wish', 'Wish list')}</TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.row.key} data-testid="pets-exalt-wish-row">
                  <TableCell><ItemName label={r.row.name} /></TableCell>
                  <TableCell>{r.effect.name}</TableCell>
                  <TableCell align="right">{r.effect.reqLevel ?? ''}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{r.fits.join(', ')}</TableCell>
                  <Drops r={r} />
                  <TableCell>
                    <WishToggle
                      name={r.row.name}
                      wished={wished.has(r.row.key)}
                      compact
                      testId="pets-exalt-wish-toggle"
                      onToggle={() => (wished.has(r.row.key) ? wishes.remove(r.row.key) : wishes.add(wishFromGear(r.row, Date.now())))}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  )
}
