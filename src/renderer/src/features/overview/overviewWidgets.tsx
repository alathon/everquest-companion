// overviewWidgets — every Overview card as a widget: its id (shared/overviewLayout.ts) to the
// component that draws it. Each widget owns its hook, so a card the player turned off subscribes
// to nothing. The combat snapshot is the one input passed down: the page already holds it for
// the hydration gate, and three cards describe the same fight with it.
//
// FIXED CARDS ARE KEYED BY ID, ADDED WIDGETS BY TYPE (plan Phase 2): an added widget is handed its
// own entry, so each copy draws its own saved settings.
//
// A WIDGET RE-RENDERS ONLY WHEN ITS OWN INPUTS MOVE (efficiency review, 2026-12-03). The page
// re-renders on every combat poll, and every card used to re-render with it. `OverviewWidget` is
// memoized, and the snapshot reaches only the cards that read it (`widgetSnap`); every other card
// gets `null` for good, so a poll passes it by. Nothing on those cards reads the wall clock off
// the page's render: the ones with a countdown run their own seconds clock.

import { memo, type JSX } from 'react'
import { Box } from '@mui/material'
import type { CombatSnapshot } from '@shared/combat'
import { isAddedEntry, type OverviewAddedEntry, type OverviewCardId, type OverviewWidgetEntry } from '@shared/overviewLayout'
import type { BazaarSavedSearch } from '@shared/bazaarSavedSearch'
import type { CombatFocus } from '../combat/combatFocus'
import type { MobTarget } from '../mobs/mobTarget'
import type { View } from '../../appViews'
import { DpsCard } from './DpsCard'
import { DpsCurveCard } from './DpsCurveCard'
import { CurrentMobCard } from './CurrentMobCard'
import { LevelingCard } from './LevelingCard'
import { RecentDropsCard } from './RecentDropsCard'
import { RecentKillsCard } from './RecentKillsCard'
import { BuffsEndingCard } from './BuffsEndingCard'
import { RespawnsHereCard } from './RespawnsHereCard'
import { MotesCard } from './MotesCard'
import { CoinCard } from './CoinCard'
import { BazaarSearchCard } from './BazaarSearchCard'
import { RespawnTimersCard } from './RespawnTimersCard'
import { LootSearchCard } from './LootSearchCard'
import { FactionsPickCard } from './FactionsPickCard'
import { useCurrentMob } from './useCurrentMob'
import { useOverviewLeveling } from './useOverviewLeveling'
import { useRecentDrops } from './useRecentDrops'
import { useRecentKills } from './useRecentKills'
import { DropMarker, OverviewEditBar, type OverviewEditProps } from './OverviewEditBar'

/** Every destination a card links to. They arrive from App.tsx: a card routes, it never navigates. */
export interface OverviewLinks {
  onOpenCombat: (f: CombatFocus) => void
  onOpenMob: (t: MobTarget) => void
  onOpenLoot: (item?: string) => void
  onOpenLeveling: () => void
  /** A plain tab switch, for the cards whose tab takes no payload (Buffs, Timers). */
  onOpenView: (v: View) => void
  /** The Bazaar tab, opened on a saved search's filters. */
  onOpenBazaar: (s: BazaarSavedSearch) => void
  /** An added widget's gear: its settings dialog. */
  onEditSettings: (id: string) => void
}

interface WidgetProps {
  snap: CombatSnapshot | null
  links: OverviewLinks
}

function TargetWidget({ snap, links }: WidgetProps): JSX.Element {
  return <CurrentMobCard state={useCurrentMob(snap)} onOpenMob={links.onOpenMob} />
}

function LevelingWidget({ links }: WidgetProps): JSX.Element {
  return <LevelingCard state={useOverviewLeveling()} onOpenLeveling={links.onOpenLeveling} />
}

function DropsWidget({ links }: WidgetProps): JSX.Element {
  return <RecentDropsCard rows={useRecentDrops()} onOpenLoot={links.onOpenLoot} />
}

function KillsWidget({ links }: WidgetProps): JSX.Element {
  return <RecentKillsCard rows={useRecentKills()} onOpenLeveling={links.onOpenLeveling} onOpenMob={links.onOpenMob} />
}

/** The fixed cards that read the combat snapshot. Every other widget is handed `null`. */
const SNAP_CARDS: ReadonlySet<OverviewCardId> = new Set<OverviewCardId>(['dps', 'target', 'dpsCurve'])

/** The snapshot this widget is given: the page's, for a card that reads it, else `null`. */
export function widgetSnap(entry: OverviewWidgetEntry, snap: CombatSnapshot | null): CombatSnapshot | null {
  return !isAddedEntry(entry) && SNAP_CARDS.has(entry.id) ? snap : null
}

const WIDGETS: Readonly<Record<OverviewCardId, (p: WidgetProps) => JSX.Element>> = {
  dps: ({ snap, links }) => <DpsCard snap={snap} onOpenCombat={links.onOpenCombat} />,
  leveling: LevelingWidget,
  target: TargetWidget,
  dpsCurve: ({ snap }) => <DpsCurveCard snap={snap} />,
  drops: DropsWidget,
  kills: KillsWidget,
  buffs: ({ links }) => <BuffsEndingCard onOpenBuffs={() => links.onOpenView('buffs')} />,
  respawns: ({ links }) => <RespawnsHereCard onOpenTimers={() => links.onOpenView('timers')} />,
  motes: ({ links }) => <MotesCard onOpenLoot={() => links.onOpenLoot()} />,
  coin: ({ links }) => <CoinCard onOpenLeveling={links.onOpenLeveling} />
}

/** An added widget: the component for its type, with its own entry. */
function AddedWidget({ entry, links }: { entry: OverviewAddedEntry; links: OverviewLinks }): JSX.Element {
  const onEditSettings = (): void => {
    links.onEditSettings(entry.id)
  }
  switch (entry.type) {
    case 'bazaar':
      return (
        <BazaarSearchCard
          id={entry.id}
          settings={entry.settings}
          onOpenBazaar={links.onOpenBazaar}
          onOpenLoot={links.onOpenLoot}
          onEditSettings={onEditSettings}
        />
      )
    case 'timers':
      return <RespawnTimersCard id={entry.id} settings={entry.settings} onOpenTimers={() => links.onOpenView('timers')} onEditSettings={onEditSettings} />
    case 'loot':
      return <LootSearchCard id={entry.id} settings={entry.settings} onOpenLoot={links.onOpenLoot} onEditSettings={onEditSettings} />
    case 'factions':
      return <FactionsPickCard id={entry.id} settings={entry.settings} onOpenFactions={() => links.onOpenView('factions')} onEditSettings={onEditSettings} />
  }
}

function WidgetBody({ entry, snap, links }: WidgetProps & { entry: OverviewWidgetEntry }): JSX.Element {
  if (isAddedEntry(entry)) return <AddedWidget entry={entry} links={links} />
  const Card = WIDGETS[entry.id]
  return <Card snap={snap} links={links} />
}

interface OverviewWidgetProps extends WidgetProps {
  entry: OverviewWidgetEntry
  /** Columns it spans on screen: the stored width cut to the columns the page has. */
  span: number
  /** Edit layout's bar and drag state; null outside the mode. */
  edit: OverviewEditProps | null
}

/**
 * One card: the grid item. It spans its columns, and the card inside grows to the row's height
 * (a row is as tall as its tallest card). In Edit layout it wears the edit bar above the card, the
 * card itself takes no clicks (so a drag never opens a tab), and the drop marker shows on the
 * side the dragged card would land.
 */
export const OverviewWidget = memo(function OverviewWidget({ entry, span, edit, snap, links }: OverviewWidgetProps): JSX.Element {
  const id = entry.id
  const dragging = edit?.drag.drag
  const marker = dragging?.slot?.id === id ? dragging.slot.side : null
  return (
    <Box
      data-overview-widget={id}
      data-span={span}
      sx={{
        gridColumn: `span ${String(span)}`,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        minHeight: 0,
        opacity: dragging?.id === id ? 0.45 : 1,
        '& > [data-card]': { flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
        '& > [data-card] > *': { flexGrow: 1, minWidth: 0 }
      }}
    >
      {edit && <OverviewEditBar entry={entry} edit={edit} />}
      <Box data-card sx={edit ? { pointerEvents: 'none', userSelect: 'none' } : undefined}>
        <WidgetBody entry={entry} snap={snap} links={links} />
      </Box>
      {marker && <DropMarker side={marker} />}
    </Box>
  )
})
