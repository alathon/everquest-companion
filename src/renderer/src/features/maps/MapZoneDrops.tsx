// MapZoneDrops.tsx — "DROPS BY MOB", the sidebar's third view (owner, 2026-12-15: "so I can see a list of all loot in the
// zone for raid or normal"; requirements/loot-place.md). Every item that drops in the zone for the toolbar's All / Normal /
// Raid choice, grouped by mob (shared/zonePlace.ts `zoneDropsByMob`): the wiki's table for each mob the Era chip lists,
// plus what you looted off it in that view, tiers folded ("seen 3× · +1, +2"). Each item keeps the app's marks: the item
// card on hover, the Loot tab on click, an upgrade's gain, the wish list and quest plan, "held" when an export holds it,
// and "yours" for loot the wiki does not list. The mob's place chips sit on its heading. Hide junk applies. The page's
// common loot (a shared table, often ultra rare) is a short list of its own under each mob, its rarity on each line,
// "+N common loot" opening the rest (owner, 2026-12-15: the upgrade marker counted it, the lists did not show it).

import { useMemo, useState, type JSX } from 'react'
import { Box, Button, Typography } from '@mui/material'
import { JUNK_TITLE } from '@shared/junkItem'
import { mobKey } from '@shared/planner/itemSupply'
import { tiersText } from '@shared/mobDrops'
import { commonSplit, filterDropGroups, zoneDropsByMob, type ZoneDropGroup, type ZoneDropLine } from '@shared/zonePlace'
import { CellLink } from '../../lib/CellLink'
import { ItemIcon } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { useMobPlaces } from '../../lib/mobPlaces'
import { PlaceChips } from '../../lib/PlaceChips'
import { useHeldWhere } from '../inventory/useHeldWhere'
import { DonorName } from '../planner/PlannerChips'
import { CARD_DOOR, DropMarks } from './MapMobCard'
import type { MobPaneRow } from './mobPins'
import { packMobKey, useZoneLoot } from './useZoneLootHere'
import { junkHiddenText, placeNoteText, useCorpseLoot, useHideJunk, usePlaceMode } from './zonePlace'

/** Mobs shown before "Show all". */
const FIRST_MOBS = 30
/** A mob's common loot lines shown before "+N common loot". */
const FIRST_COMMON = 3

function DropLine({ line, held, onOpenLoot }: { line: ZoneDropLine; held: string; onOpenLoot?: ((name: string) => void) | undefined }): JSX.Element {
  const { markOf } = useZoneLoot()
  return (
    <Box data-testid="maps-drops-item" data-item={line.name} sx={{ pl: 2, pr: 1, typography: 'caption', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      <ItemIcon name={line.name} size={16} inline sx={{ mr: 0.5 }} />
      <KnownItemTooltip name={line.name} clickThrough>
        <span>
          <DonorName name={line.name} onOpen={onOpenLoot} noTitle />
        </span>
      </KnownItemTooltip>
      {line.seen !== undefined && <Box component="span" sx={{ color: 'success.light' }}>{` · seen ${String(line.seen)}×`}</Box>}
      {line.rarity !== undefined && <Box component="span" data-testid="maps-drops-rarity" sx={{ color: 'text.secondary' }}>{` · ${line.rarity}`}</Box>}
      {line.tiers !== undefined && <Box component="span" data-testid="maps-drops-tiers" sx={{ color: 'text.secondary' }}>{` · ${tiersText(line.tiers)}`}</Box>}
      {!line.wiki && <Box component="span" title="You looted it off this mob; its wiki page does not list it" sx={{ color: 'text.secondary' }}>{' · yours'}</Box>}
      {held !== '' && <Box component="span" title={held} data-testid="maps-drops-held" sx={{ color: 'text.secondary' }}>{' · held'}</Box>}
      <DropMarks name={line.name} marks={markOf(line.name)} />
    </Box>
  )
}

function Group({ g, paneRow, onMob, onOpenLoot }: { g: ZoneDropGroup; paneRow: MobPaneRow | undefined; onMob: (row: MobPaneRow, el: Element) => void; onOpenLoot?: ((name: string) => void) | undefined }): JSX.Element {
  const where = useHeldWhere()
  const { known, common } = commonSplit(g.drops)
  return (
    <Box data-testid="maps-drops-mob" data-mob={g.name} sx={{ pb: 0.5 }}>
      <Box sx={{ px: 1, typography: 'body2', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} {...{ [CARD_DOOR]: '' }}>
        {paneRow === undefined ? g.name : <CellLink text={g.name} onOpen={() => { onMob(paneRow, document.activeElement ?? document.body) }} />}
        {g.level !== '' && <Box component="span" sx={{ color: 'text.disabled', fontWeight: 400, ml: 0.75, typography: 'caption' }}>{g.level}</Box>}
        <PlaceChips places={g.places} />
        {g.unplaced && <Box component="span" title="Place not known: listed under Normal so nothing is hidden" sx={{ color: 'text.disabled', fontWeight: 400, ml: 0.75, typography: 'caption' }}>place?</Box>}
      </Box>
      {known.map((d) => (
        <DropLine key={d.key} line={d} held={where(d.name)} onOpenLoot={onOpenLoot} />
      ))}
      <CommonLines lines={common} where={where} onOpenLoot={onOpenLoot} />
    </Box>
  )
}

/** The mob's common loot: a short list of its own, "+N common loot" opening the rest. */
function CommonLines({ lines, where, onOpenLoot }: { lines: readonly ZoneDropLine[]; where: (name: string) => string; onOpenLoot?: ((name: string) => void) | undefined }): JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (lines.length === 0) return null
  const shown = open ? lines : lines.slice(0, FIRST_COMMON)
  return (
    <Box data-testid="maps-drops-common">
      <Box sx={{ pl: 2, color: 'text.disabled', typography: 'caption' }}>Common loot</Box>
      {shown.map((d) => (
        <DropLine key={d.key} line={d} held={where(d.name)} onOpenLoot={onOpenLoot} />
      ))}
      {lines.length > FIRST_COMMON && (
        <Box component="button" type="button" data-testid="maps-drops-common-more" onClick={() => { setOpen(!open) }} sx={{ all: 'unset', cursor: 'pointer', pl: 2, color: 'text.secondary', typography: 'caption', '&:hover': { textDecoration: 'underline' } }}>
          {open ? 'Show less common loot' : `+${String(lines.length - FIRST_COMMON)} common loot`}
        </Box>
      )}
    </Box>
  )
}

/** Under the list: "+N junk hidden" (its hover says the rule) and the mobs this view leaves out. */
function DropsFooter({ junk, hidden }: { junk: number; hidden: number }): JSX.Element | null {
  const text = junkHiddenText(junk)
  if (text === null && hidden === 0) return null
  return (
    <Box sx={{ px: 1, pb: 1, color: 'text.disabled', typography: 'caption' }}>
      {text !== null && <span title={JUNK_TITLE} data-testid="maps-drops-junk">{text}</span>}
      {text !== null && hidden > 0 && ' · '}
      {hidden > 0 && `${String(hidden)} ${hidden === 1 ? 'mob' : 'mobs'} with drops not in this view`}
    </Box>
  )
}

export function MapZoneDrops({ query, mobs, onMob, onOpenLoot }: {
  /** The sidebar's search box: it narrows by mob and item name. */
  query: string
  /** The sidebar's mob rows, so a mob heading can open its card. */
  mobs: readonly MobPaneRow[]
  onMob: (row: MobPaneRow, el: Element) => void
  onOpenLoot?: ((name: string) => void) | undefined
}): JSX.Element {
  const { mobs: packMobs, shown, junkOf, ready } = useZoneLoot()
  const mode = usePlaceMode()
  const hideJunk = useHideJunk()
  const placesOf = useMobPlaces()
  const seenOf = useCorpseLoot()
  const [all, setAll] = useState(false)
  const drops = useMemo(
    () => zoneDropsByMob(packMobs, mode, { placesOf: (n) => placesOf(n).places, seenOf, shown: (m) => shown.has(m.key), ...(hideJunk ? { junk: junkOf } : {}) }),
    [packMobs, mode, placesOf, seenOf, shown, hideJunk, junkOf]
  )
  const groups = useMemo(() => filterDropGroups(drops.groups, query), [drops.groups, query])
  const byKey = useMemo(() => new Map(mobs.map((m) => [packMobKey(m.name), m])), [mobs])
  if (!ready) return <Typography variant="caption" sx={{ color: 'text.disabled', px: 1 }} data-testid="maps-drops-reading">Reading this zone&apos;s loot&hellip;</Typography>
  if (mode === 'raid' && !drops.raidData) {
    return <Box data-testid="maps-drops-no-raid" sx={{ p: 1, color: 'text.secondary', typography: 'caption' }}>{placeNoteText({ mode, unplaced: new Set(), raidData: false, hidden: 0, namedHidden: 0 })}</Box>
  }
  const shownGroups = all ? groups : groups.slice(0, FIRST_MOBS)
  return (
    <Box data-testid="maps-zone-drops" sx={{ pt: 0.5 }}>
      {shownGroups.length === 0 && <Box sx={{ px: 1, color: 'text.disabled', typography: 'caption' }}>{query.trim() === '' ? 'No drop is known for the mobs this view lists.' : 'No mob or item matches.'}</Box>}
      {shownGroups.map((g) => (
        <Group key={g.key} g={g} paneRow={byKey.get(packMobKey(g.name)) ?? byKey.get(mobKey(g.name))} onMob={onMob} onOpenLoot={onOpenLoot} />
      ))}
      {groups.length > FIRST_MOBS && (
        <Button size="small" sx={{ ml: 0.5 }} data-testid="maps-drops-all" onClick={() => { setAll(!all) }}>
          {all ? 'Show fewer' : `Show all ${String(groups.length)} mobs`}
        </Button>
      )}
      <DropsFooter junk={drops.junk} hidden={drops.hidden} />
    </Box>
  )
}
